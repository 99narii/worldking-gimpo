import { noStore, sameOrigin } from "../../../lib/server/admin-auth";
import { getStaff } from "../../../lib/server/staff-repository";
import { canViewSchedule, createStaffSession, recordStaffLoginFailure, staffLoginBlocked } from "../../../lib/server/staff-session";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "허용되지 않은 요청입니다." }, { status: 403, headers: noStore });
  if (staffLoginBlocked(request)) return Response.json({ error: "입력 시도가 많습니다. 15분 후 다시 시도해 주세요." }, { status: 429, headers: noStore });
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "입력 형식을 확인해 주세요." }, { status: 400, headers: noStore });
  }
  const birth = typeof body?.birth === "string" ? body.birth.trim() : "";
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, 30) : "";
  if (!/^\d{6}$/.test(birth)) return Response.json({ error: "생년월일 6자리를 입력해 주세요. (예: 911212)" }, { status: 400, headers: noStore });
  try {
    const matches = (await getStaff()).filter((person) => person.birthDate === birth && canViewSchedule(person));
    // 이름은 띄어쓰기를 무시하고 비교합니다("유 도겸" = "유도겸").
    const compact = (value: string) => value.replace(/\s+/g, "");
    const candidates = name ? matches.filter((person) => compact(person.name) === compact(name)) : matches;
    if (!candidates.length) {
      recordStaffLoginFailure(request);
      return Response.json({ error: name ? "이름과 생년월일이 일치하는 직원이 없습니다." : "등록된 생년월일이 아닙니다. 관리자에게 문의해 주세요." }, { status: 401, headers: noStore });
    }
    // 생년월일이 같은 직원이 있으면 이름도 받습니다. (다른 직원이 있다는 사실은 알리지 않습니다)
    if (candidates.length > 1) return Response.json({ needName: true }, { status: 409, headers: noStore });
    await createStaffSession(candidates[0]);
    return Response.json({ ok: true }, { headers: noStore });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "로그인하지 못했습니다." }, { status: 503, headers: noStore });
  }
}
