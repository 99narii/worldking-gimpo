import { canManageStaff, canViewAttendance, getAdminSession, noStore, sameOrigin } from "../../../lib/server/admin-auth";
import { applyScheduleToFuture } from "../../../lib/server/attendance-repository";
import { getStaff, saveStaff, StaffConflict, StaffSetupError } from "../../../lib/server/staff-repository";
import { hasSupabase } from "../../../lib/server/supabase";
import { redactStaff, validateStaff } from "../../../lib/staff";

const mode = () => (hasSupabase() ? "supabase" : "local");
const forbidden = () => Response.json({ error: "직원 정보는 대표 계정만 수정할 수 있어요." }, { status: 403, headers: noStore });
const fail = (error: unknown, fallback: string, status = 503) =>
  Response.json({ error: error instanceof Error ? error.message : fallback }, { status, headers: noStore });

export async function GET() {
  const session = await getAdminSession();
  if (!session) return Response.json({ error: "로그인이 필요합니다." }, { status: 401, headers: noStore });
  // 매니저는 근태 입력에 필요한 이름·근무 일정만 받습니다(급여·계좌·연락처 제외).
  if (!canViewAttendance(session)) return forbidden();
  try {
    return Response.json({ staff: canManageStaff(session) ? await getStaff() : (await getStaff()).map(redactStaff), mode: mode() }, { headers: noStore });
  } catch (error) {
    return fail(error, "직원 정보를 불러오지 못했습니다.");
  }
}

export async function PUT(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "허용되지 않은 요청입니다." }, { status: 403, headers: noStore });
  const session = await getAdminSession();
  if (!session) return Response.json({ error: "로그인이 필요합니다." }, { status: 401, headers: noStore });
  if (!canManageStaff(session)) return forbidden();
  if (Number(request.headers.get("content-length")) > 16384) return Response.json({ error: "요청이 너무 큽니다." }, { status: 413, headers: noStore });
  let input;
  let applyFuture = false;
  try {
    const body = await request.json();
    // 근무 요일·시간을 바꿨을 때 "앞으로 일정 모두 수정"을 고르면 true
    applyFuture = body?.applyFuture === true;
    input = validateStaff(body);
  } catch (error) {
    return fail(error, "입력값을 확인해 주세요.", 400);
  }
  try {
    const previous = input.id ? (await getStaff()).find((item) => item.id === input.id) : undefined;
    const id = await saveStaff(input, session.id);
    const staff = await getStaff();
    let schedule: { changed: number; skipped: number } | null = null;
    const saved = staff.find((item) => item.id === id);
    if (applyFuture && saved) {
      try {
        schedule = await applyScheduleToFuture(saved, previous?.name ?? saved.name, session.id);
      } catch {
        return Response.json({ id, staff, mode: mode(), scheduleError: "직원 정보는 저장했지만 앞으로 일정을 바꾸지 못했어요. 근태 관리에서 확인해 주세요." }, { headers: noStore });
      }
    }
    return Response.json({ id, staff, mode: mode(), schedule }, { headers: noStore });
  } catch (error) {
    return fail(error, "직원 정보를 저장하지 못했습니다.", error instanceof StaffConflict ? 409 : error instanceof StaffSetupError ? 503 : 400);
  }
}
