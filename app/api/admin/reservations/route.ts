import { getAdminSession, noStore, sameOrigin } from "../../../lib/server/admin-auth";
import { ReservationRejected, setReservationStatus, updateReservation } from "../../../lib/server/reservation-repository";
import { formatMobilePhone, isValidMobilePhone } from "../../../lib/reservation-contact";

const fail = (message: string, status: number) => Response.json({ error: message }, { status, headers: noStore });
const ACTIONS = ["confirmed", "completed", "cancelled"] as const;

/** 예약 상태 변경 { ids: string[], status: "confirmed" | "completed" | "cancelled", fullRentalIds?: string[] (확정 시 전체 대관) } */
export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return fail("허용되지 않은 요청입니다.", 403);
  const session = await getAdminSession();
  if (!session) return fail("로그인이 필요합니다.", 401);
  let ids: string[];
  let status: (typeof ACTIONS)[number];
  let fullRentalIds: string[];
  try {
    const body = await request.json();
    ids = Array.isArray(body.ids) ? body.ids.map(String) : [];
    status = body.status;
    fullRentalIds = Array.isArray(body.fullRentalIds) ? body.fullRentalIds.map(String) : [];
    if (!ACTIONS.includes(status) || ids.length > 500) throw new Error();
  } catch {
    return fail("요청 형식이 올바르지 않습니다.", 400);
  }
  try {
    await setReservationStatus(ids, status, session.id, fullRentalIds);
    return Response.json({ ok: true }, { headers: noStore });
  } catch (error) {
    if (error instanceof ReservationRejected) return fail(error.message, 409);
    return fail(error instanceof Error ? error.message : "예약 상태를 바꾸지 못했습니다.", 503);
  }
}

/** 예약 수정 { id, date, time, endTime?, name, phone, children, adults, fullRental? } — 신청·확정 상태만 */
export async function PUT(request: Request) {
  if (!sameOrigin(request)) return fail("허용되지 않은 요청입니다.", 403);
  const session = await getAdminSession();
  if (!session) return fail("로그인이 필요합니다.", 401);
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return fail("요청 형식이 올바르지 않습니다.", 400);
  }
  const text = (key: string) => (typeof body[key] === "string" ? (body[key] as string).trim() : "");
  const edit = {
    id: text("id"), date: text("date"), time: text("time"), endTime: text("endTime") || undefined, name: text("name"),
    phone: formatMobilePhone(text("phone")), children: Number(body.children), adults: Number(body.adults), fullRental: body.fullRental === true,
  };
  if (!/^[0-9a-f-]{36}$/i.test(edit.id)) return fail("예약을 확인해 주세요.", 400);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(edit.date) || !/^\d{2}:(00|30)$/.test(edit.time) || (edit.endTime && !/^\d{2}:(00|30)$/.test(edit.endTime))) return fail("방문 날짜와 시간을 확인해 주세요.", 400);
  if (!edit.name || edit.name.length > 20) return fail("예약자 이름(단체명)은 1~20자로 입력해 주세요.", 400);
  if (!isValidMobilePhone(edit.phone)) return fail("올바른 휴대폰 번호를 입력해 주세요.", 400);
  if (!Number.isInteger(edit.children) || edit.children < 1 || edit.children > 200) return fail("어린이 인원은 1~200명으로 입력해 주세요.", 400);
  if (!Number.isInteger(edit.adults) || edit.adults < 1 || edit.adults > 99) return fail("보호자 인원은 1~99명으로 입력해 주세요.", 400);
  try {
    await updateReservation(edit, session.id);
    return Response.json({ ok: true }, { headers: noStore });
  } catch (error) {
    if (error instanceof ReservationRejected) return fail(error.message, 409);
    return fail(error instanceof Error ? error.message : "예약을 수정하지 못했습니다.", 503);
  }
}
