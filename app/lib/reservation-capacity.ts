import type { Reservation } from "./site-data";

export const SLOT_CAPACITY = 200;
export const VISIT_MINUTES = 120;
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

// Count occupancy only at the requested arrival time, not across its future stay.
// An 11:00 booking affects 11:00 and 12:00, never an earlier arrival.
// Pending bookings also hold capacity; cancellations release it.
export function bookedChildren(reservations: Reservation[], date: string, time: string, excludeId?: string) {
  const start = minutes(time);
  return reservations.reduce((sum, item) => {
    const arrival = minutes(item.time);
    const active = item.id !== excludeId && item.date === date && item.status !== "cancelled" && arrival <= start && start < arrival + VISIT_MINUTES;
    return sum + (active ? item.children : 0);
  }, 0);
}

// A party room is closed when another active booking of the same room overlaps the 2-hour stay.
export function partyRoomTaken(reservations: Reservation[], date: string, time: string, room: string, excludeId?: string) {
  const start = minutes(time);
  return reservations.some(
    (item) =>
      item.id !== excludeId &&
      item.type === "party" &&
      item.partyRoom === room &&
      item.date === date &&
      item.status !== "cancelled" &&
      Math.abs(minutes(item.time) - start) < VISIT_MINUTES,
  );
}

export function assertReservationCapacity(reservations: Reservation[], reservation: Reservation) {
  if (!Number.isInteger(reservation.children) || reservation.children < 10 || reservation.children > SLOT_CAPACITY) throw new Error("어린이 인원은 10~200명으로 입력해 주세요.");
  // Accept up to 200 children when existing occupancy is below 200, then close at 200 or above.
  if (bookedChildren(reservations, reservation.date, reservation.time, reservation.id) >= SLOT_CAPACITY) {
    throw new Error("선택한 시간의 예약이 마감되었습니다. 다른 시간을 선택해 주세요.");
  }
  if (reservation.type === "party" && reservation.partyRoom && partyRoomTaken(reservations, reservation.date, reservation.time, reservation.partyRoom, reservation.id)) {
    throw new Error("선택한 시간에 해당 파티룸 예약이 마감되었습니다. 다른 시간을 선택해 주세요.");
  }
}
