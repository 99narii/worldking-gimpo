import { getAdminSession, noStore, sameOrigin } from "../../../lib/server/admin-auth";
import { ReservationRejected, setReservationStatus } from "../../../lib/server/reservation-repository";

const fail = (message: string, status: number) => Response.json({ error: message }, { status, headers: noStore });
const ACTIONS = ["confirmed", "completed", "cancelled"] as const;

/** 예약 상태 변경 { ids: string[], status: "confirmed" | "completed" | "cancelled" } */
export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return fail("허용되지 않은 요청입니다.", 403);
  const session = await getAdminSession();
  if (!session) return fail("로그인이 필요합니다.", 401);
  let ids: string[];
  let status: (typeof ACTIONS)[number];
  try {
    const body = await request.json();
    ids = Array.isArray(body.ids) ? body.ids.map(String) : [];
    status = body.status;
    if (!ACTIONS.includes(status) || ids.length > 500) throw new Error();
  } catch {
    return fail("요청 형식이 올바르지 않습니다.", 400);
  }
  try {
    await setReservationStatus(ids, status, session.id);
    return Response.json({ ok: true }, { headers: noStore });
  } catch (error) {
    if (error instanceof ReservationRejected) return fail(error.message, 409);
    return fail(error instanceof Error ? error.message : "예약 상태를 바꾸지 못했습니다.", 503);
  }
}
