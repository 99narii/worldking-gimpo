import type { Reservation } from "./site-data";

export type ReservationAction = "confirmed" | "completed" | "cancelled";
export function canChangeReservation(status: Reservation["status"], next: ReservationAction) {
  return next === "confirmed" ? status === "pending" : next === "completed" ? status === "confirmed" : status === "pending" || status === "confirmed";
}

export function changeReservationStatuses(reservations: Reservation[], ids: string[], next: ReservationAction) {
  const targets = new Set(ids);
  if (!targets.size) throw new Error("처리할 예약을 선택해 주세요.");
  for (const id of targets) {
    const item = reservations.find(reservation => reservation.id === id);
    if (!item || !canChangeReservation(item.status, next)) throw new Error("예약 상태가 변경되었습니다. 목록을 확인한 후 다시 시도해 주세요.");
  }
  return reservations.map(item => targets.has(item.id) ? { ...item, status: next } : item);
}
