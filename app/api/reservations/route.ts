import { noStore, sameOrigin } from "../../lib/server/admin-auth";
import { createReservation, ReservationRejected } from "../../lib/server/reservation-repository";
import { isValidMobilePhone } from "../../lib/reservation-contact";
import type { Reservation } from "../../lib/site-data";

// 같은 IP에서 짧은 시간에 너무 많이 접수하지 못하게 합니다(프로세스 메모리 기준의 간단한 제한).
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
  return entry.count <= 10;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bad = (message: string, status = 400) => Response.json({ error: message }, { status, headers: noStore });

/** 손님 예약 접수 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return bad("허용되지 않은 요청입니다.", 403);
  if (Number(request.headers.get("content-length")) > 4096) return bad("요청이 너무 큽니다.", 413);
  if (!allowed(request)) return bad("잠시 후 다시 시도해 주세요.", 429);
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return bad("요청 형식이 올바르지 않습니다.");
  }
  const type = body.type === "party" ? "party" : body.type === "group" ? "group" : null;
  const name = String(body.name ?? "").trim();
  const phone = String(body.phone ?? "");
  const item: Reservation = {
    id: String(body.requestId ?? ""),
    date: String(body.date ?? ""),
    time: String(body.time ?? ""),
    ...(type === "party" ? { endTime: String(body.endTime ?? ""), partyRoom: String(body.partyRoom ?? "") } : {}),
    name,
    phone,
    children: Number(body.children),
    adults: Number(body.adults),
    type: type ?? "group",
    status: "pending",
  };
  if (!type) return bad("예약 종류를 확인해 주세요.");
  if (!UUID.test(item.id)) return bad("요청 형식이 올바르지 않습니다.");
  if (!DATE.test(item.date) || !TIME.test(item.time) || (type === "party" && !TIME.test(item.endTime ?? ""))) return bad("방문 날짜와 시간을 확인해 주세요.");
  if (!name || name.length > 20) return bad("예약자 이름(단체명)은 1~20자로 입력해 주세요.");
  if (!isValidMobilePhone(phone)) return bad("올바른 휴대폰 번호를 입력해 주세요.");
  try {
    const id = await createReservation(item, item.id, body.consent === true);
    return Response.json({ id }, { status: 201, headers: noStore });
  } catch (error) {
    if (error instanceof ReservationRejected) return bad(error.message, 409);
    return bad(error instanceof Error ? error.message : "예약을 저장하지 못했습니다.", 503);
  }
}
