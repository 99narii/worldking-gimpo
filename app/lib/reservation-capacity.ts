import storeInfo from "./store-info.json";
import { bookableRooms, reservationEnd, ROOM_MIN_MINUTES, roomNameOf, toMinutes, type Reservation } from "./site-data";

export const SLOT_CAPACITY = 200;
/** 예약 최소 어린이 인원 */
export const MIN_CHILDREN = 3;
/** 보호자 인원: 100명 미만 */
export const MAX_ADULTS = 99;
export const VISIT_MINUTES = 120;
const minutes = toMinutes;
/** 룸은 영업시간 안에서 30분 단위로 예약합니다. */
export const ROOM_OPEN = storeInfo.hours.open;
export const ROOM_CLOSE = storeInfo.hours.close;

// Count occupancy only at the requested arrival time, not across its future stay.
// An 11:00 booking affects 11:00 and 12:00, never an earlier arrival.
// Pending bookings also hold capacity; cancellations release it.
export function bookedChildren(reservations: Reservation[], date: string, time: string, excludeId?: string) {
  const start = minutes(time);
  return reservations.reduce((sum, item) => {
    const arrival = minutes(item.time);
    const active = item.id !== excludeId && item.date === date && item.status !== "cancelled" && arrival <= start && start < minutes(reservationEnd(item));
    return sum + (active ? item.children : 0);
  }, 0);
}

// 같은 룸에 [start, end) 와 겹치는 예약(취소 제외)이 있으면 true.
export function roomBusy(reservations: Reservation[], date: string, room: string, start: string, end: string, excludeId?: string) {
  const from = minutes(start);
  const to = minutes(end);
  return reservations.some(
    (item) =>
      item.id !== excludeId &&
      item.type === "party" &&
      roomNameOf(item.partyRoom) === room &&
      item.date === date &&
      item.status !== "cancelled" &&
      minutes(item.time) < to &&
      from < minutes(reservationEnd(item)),
  );
}

export function assertReservationCapacity(reservations: Reservation[], reservation: Reservation) {
  if (!Number.isInteger(reservation.children) || reservation.children < MIN_CHILDREN || reservation.children > SLOT_CAPACITY) throw new Error(`어린이 인원은 ${MIN_CHILDREN}~200명으로 입력해 주세요.`);
  if (!Number.isInteger(reservation.adults) || reservation.adults < 1 || reservation.adults > MAX_ADULTS) throw new Error(`보호자 인원은 1~${MAX_ADULTS}명으로 입력해 주세요.`);
  // Accept up to 200 children when existing occupancy is below 200, then close at 200 or above.
  if (bookedChildren(reservations, reservation.date, reservation.time, reservation.id) >= SLOT_CAPACITY) {
    throw new Error("선택한 시간의 예약이 마감되었습니다. 다른 시간을 선택해 주세요.");
  }
  if (reservation.type === "party") {
    const room = reservation.partyRoom ?? "";
    const end = reservation.endTime ?? "";
    if (!bookableRooms.some((item) => item === room)) throw new Error("미니룸은 예약 없이 현장에서만 이용할 수 있어요. 파티룸으로 예약해 주세요.");
    const valid = /^\d{2}:(00|30)$/;
    if (!valid.test(reservation.time) || !valid.test(end) || minutes(end) <= minutes(reservation.time) || reservation.time < ROOM_OPEN || end > ROOM_CLOSE) {
      throw new Error(`룸 이용 시간은 ${ROOM_OPEN}~${ROOM_CLOSE} 사이에서 30분 단위로 골라 주세요.`);
    }
    if (minutes(end) - minutes(reservation.time) < ROOM_MIN_MINUTES) throw new Error("룸은 최소 2시간부터 예약할 수 있어요.");
    if (roomBusy(reservations, reservation.date, room, reservation.time, end, reservation.id)) {
      throw new Error(`선택한 시간에 ${room} 예약이 이미 있어요. 다른 시간이나 룸을 선택해 주세요.`);
    }
  }
}
