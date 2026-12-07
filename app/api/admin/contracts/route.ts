import { canManageStaff, getAdminSession, noStore, sameOrigin } from "../../../lib/server/admin-auth";
import { ContractError, contractOverview, issueContractLink, revokeContractLinks } from "../../../lib/server/contracts";
import { getStaff } from "../../../lib/server/staff-repository";
import { contractProblems } from "../../../lib/contract";

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: noStore });
async function owner(request: Request, write: boolean) {
  if (write && !sameOrigin(request)) return { error: reply({ error: "허용되지 않은 요청입니다." }, 403) };
  const session = await getAdminSession();
  if (!session) return { error: reply({ error: "로그인이 필요합니다." }, 401) };
  if (!canManageStaff(session)) return { error: reply({ error: "근로계약서는 대표 계정만 관리할 수 있어요." }, 403) };
  return { session };
}
async function staffMember(id: string) {
  return (await getStaff()).find((person) => person.id === id);
}
const fail = (error: unknown) =>
  error instanceof ContractError ? reply({ error: error.message }, error.status) : reply({ error: "처리하지 못했어요. 잠시 후 다시 시도해 주세요." }, 503);

/** GET ?staffId= → 링크 상태·서명한 계약서(임시 열람 주소)·재계약 필요 여부·발급 불가 사유 */
export async function GET(request: Request) {
  const auth = await owner(request, false);
  if (auth.error) return auth.error;
  const person = await staffMember(new URL(request.url).searchParams.get("staffId") ?? "");
  if (!person) return reply({ error: "직원을 찾을 수 없어요." }, 404);
  try {
    return reply({ ...(await contractOverview(person)), problems: contractProblems(person) });
  } catch (error) {
    return fail(error);
  }
}

/** POST { staffId } → 새 서명 링크(이전 링크는 무효) */
export async function POST(request: Request) {
  const auth = await owner(request, true);
  if (auth.error) return auth.error;
  const body = await request.json().catch(() => ({}));
  const person = await staffMember(String(body.staffId ?? ""));
  if (!person) return reply({ error: "직원을 찾을 수 없어요. 저장한 뒤 다시 시도해 주세요." }, 404);
  const problems = contractProblems(person);
  if (problems.length) return reply({ error: problems.join(" ") }, 400);
  try {
    const { token, expiresAt } = await issueContractLink(person, auth.session.id);
    return reply({ url: `${new URL(request.url).origin}/contract/${token}`, expiresAt });
  } catch (error) {
    return fail(error);
  }
}

/** DELETE { staffId } → 아직 안 쓴 링크 취소 */
export async function DELETE(request: Request) {
  const auth = await owner(request, true);
  if (auth.error) return auth.error;
  const body = await request.json().catch(() => ({}));
  try {
    await revokeContractLinks(String(body.staffId ?? ""));
    return reply({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
