import { noStore, sameOrigin } from "../../lib/server/admin-auth";
import { checkLink, ContractError, submitContract, verifyContractSigner } from "../../lib/server/contracts";

// 같은 IP에서 짧은 시간에 너무 많이 시도하지 못하게(프로세스 메모리 기준의 간단한 제한)
const attempts = new Map<string, { count: number; until: number }>();
function allowed(request: Request) {
  const key = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || entry.until < now) {
    attempts.set(key, { count: 1, until: now + 10 * 60 * 1000 });
    return true;
  }
  entry.count += 1;
  return entry.count <= 30;
}
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: noStore });
const text = (value: unknown, max = 200) => String(value ?? "").trim().slice(0, max);

/** 직원 전자 근로계약서: { action: "check" | "verify" | "submit", token, ... } */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply({ error: "허용되지 않은 요청입니다." }, 403);
  if (Number(request.headers.get("content-length")) > 600_000) return reply({ error: "서명 이미지가 너무 커요. 서명을 지우고 다시 해 주세요." }, 413);
  if (!allowed(request)) return reply({ error: "잠시 후 다시 시도해 주세요." }, 429);
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return reply({ error: "요청 형식이 올바르지 않습니다." }, 400);
  }
  const token = text(body.token, 80);
  try {
    if (body.action === "check") {
      await checkLink(token);
      return reply({ ok: true });
    }
    if (body.action === "verify") {
      const { terms } = await verifyContractSigner(token, text(body.name, 30), text(body.phone, 20));
      return reply({ terms });
    }
    if (body.action === "submit") {
      const result = await submitContract(
        token,
        {
          name: text(body.name, 30),
          birthDate: text(body.birthDate, 6),
          bank: text(body.bank, 20),
          accountNumber: text(body.accountNumber, 30),
          accountHolder: text(body.accountHolder, 30),
          address: text(body.address, 200),
        },
        String(body.signature ?? ""),
        { content: body.agreeContent === true, privacy: body.agreePrivacy === true },
        text(request.headers.get("user-agent"), 300),
      );
      return reply(result);
    }
    return reply({ error: "요청 형식이 올바르지 않습니다." }, 400);
  } catch (error) {
    if (error instanceof ContractError) return reply({ error: error.message }, error.status);
    console.error(error);
    return reply({ error: "처리하지 못했어요. 잠시 후 다시 시도해 주세요." }, 503);
  }
}
