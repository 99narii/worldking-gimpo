import { noStore } from "../../../lib/server/admin-auth";
import { payslipsOf } from "../../../lib/server/payroll-repository";
import { getStaffSession } from "../../../lib/server/staff-session";

/** 로그인한 직원 본인의 급여명세서(실제 지급 후 대표가 저장한 것만) */
export async function GET() {
  const person = await getStaffSession();
  if (!person) return Response.json({ error: "로그인이 필요합니다." }, { status: 401, headers: noStore });
  try {
    return Response.json({ name: person.name, birthDate: person.birthDate, payslips: await payslipsOf(person.id) }, { headers: noStore });
  } catch {
    return Response.json({ error: "급여명세서를 불러오지 못했어요. 잠시 후 다시 시도해 주세요." }, { status: 503, headers: noStore });
  }
}
