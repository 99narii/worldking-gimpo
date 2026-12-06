import { canViewAttendance, getAdminSession, noStore, sameOrigin } from "../../../lib/server/admin-auth";
import { AttendanceConflict, fillMonthFromSchedule, getAttendance, saveAttendance } from "../../../lib/server/attendance-repository";
import { getStaff } from "../../../lib/server/staff-repository";
import { fixedShift, monthDates } from "../../../lib/staff";
import { hasSupabase } from "../../../lib/server/supabase";
import { validateAttendanceDay } from "../../../lib/attendance";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const mode = () => (hasSupabase() ? "supabase" : "local");
const forbidden = () => Response.json({ error: "근태 관리 권한이 없는 계정이에요." }, { status: 403, headers: noStore });
const fail = (error: unknown, fallback: string, status = 503) =>
  Response.json({ error: error instanceof Error ? error.message : fallback }, { status, headers: noStore });

export async function GET(request: Request) {
  const session = await getAdminSession();
  if (!session) return Response.json({ error: "로그인이 필요합니다." }, { status: 401, headers: noStore });
  if (!canViewAttendance(session)) return forbidden();
  const params = new URL(request.url).searchParams;
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  if (!DATE.test(from) || !DATE.test(to) || from > to) return Response.json({ error: "조회 기간을 확인해 주세요." }, { status: 400, headers: noStore });
  try {
    return Response.json({ days: await getAttendance(from, to), mode: mode() }, { headers: noStore });
  } catch (error) {
    return fail(error, "근태를 불러오지 못했습니다.");
  }
}

export async function PUT(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "허용되지 않은 요청입니다." }, { status: 403, headers: noStore });
  const session = await getAdminSession();
  if (!session) return Response.json({ error: "로그인이 필요합니다." }, { status: 401, headers: noStore });
  if (!canViewAttendance(session)) return forbidden();
  if (Number(request.headers.get("content-length")) > 65536) return Response.json({ error: "요청이 너무 큽니다." }, { status: 413, headers: noStore });
  let input;
  try {
    input = validateAttendanceDay(await request.json());
  } catch (error) {
    return fail(error, "입력값을 확인해 주세요.", 400);
  }
  try {
    await saveAttendance(input, session.id);
    return Response.json({ days: await getAttendance(input.date, input.date), mode: mode() }, { headers: noStore });
  } catch (error) {
    return fail(error, "근태를 저장하지 못했습니다.", error instanceof AttendanceConflict ? 409 : 503);
  }
}

// POST { month: "YYYY-MM" }: save every unsaved day of the month from each employee's fixed weekdays/hours (from their hire date).
export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "허용되지 않은 요청입니다." }, { status: 403, headers: noStore });
  const session = await getAdminSession();
  if (!session) return Response.json({ error: "로그인이 필요합니다." }, { status: 401, headers: noStore });
  if (!canViewAttendance(session)) return forbidden();
  let month = "";
  try {
    month = String((await request.json())?.month ?? "");
  } catch {}
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return Response.json({ error: "월을 확인해 주세요." }, { status: 400, headers: noStore });
  try {
    const dates = monthDates(month);
    const [staff, saved] = await Promise.all([getStaff(), getAttendance(dates[0], dates.at(-1)!)]);
    const savedDates = new Set(saved.map((day) => day.date));
    const planned = dates
      .filter((date) => !savedDates.has(date))
      .map((date) => ({ date, entries: staff.map((person) => fixedShift(person, date)).filter((entry) => entry !== null) }))
      .filter((day) => day.entries.length);
    const created = await fillMonthFromSchedule(planned, session.id);
    return Response.json({ created, skipped: savedDates.size, days: await getAttendance(dates[0], dates.at(-1)!), mode: mode() }, { headers: noStore });
  } catch (error) {
    return fail(error, "고정 근무를 저장하지 못했습니다.");
  }
}

