"use client";
import { useEffect, useRef, useState } from "react";
import { Save, X } from "lucide-react";
import { reservationTypes, ROOM_MIN_MINUTES, roomNameOf, toMinutes, toTime, type Reservation } from "../lib/site-data";
import { formatMobilePhone } from "../lib/reservation-contact";
import { ROOM_CLOSE, ROOM_OPEN } from "../lib/reservation-capacity";
import { updateReservationDetails } from "../lib/site-store";
import { Field } from "./admin-ui";

/** 30분 단위 시각 목록 [from, to] */
const halfHours = (from: string, to: string) => {
  const list: string[] = [];
  for (let value = toMinutes(from); value <= toMinutes(to); value += 30) list.push(toTime(value));
  return list;
};
// 단체: 10:00~17:30 시작 / 파티룸: 영업시간 안에서 최소 2시간
const GROUP_STARTS = halfHours("10:00", "17:30");
const ROOM_STARTS = halfHours(ROOM_OPEN, toTime(toMinutes(ROOM_CLOSE) - ROOM_MIN_MINUTES));

/** 관리자 예약 수정 창. 종류·룸은 바꿀 수 없고, 날짜·시간·예약자·인원·전체 대관을 고칩니다. */
export default function ReservationEditDialog({ reservation, onClose, onSaved }: { reservation: Reservation; onClose: () => void; onSaved: (message: string) => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const isRoom = reservation.type === "party";
  const [date, setDate] = useState(reservation.date);
  const [time, setTime] = useState(reservation.time);
  const [endTime, setEndTime] = useState(reservation.endTime ?? toTime(toMinutes(reservation.time) + ROOM_MIN_MINUTES));
  const [name, setName] = useState(reservation.name);
  const [phone, setPhone] = useState(reservation.phone);
  const [children, setChildren] = useState(String(reservation.children));
  const [adults, setAdults] = useState(String(reservation.adults));
  const [fullRental, setFullRental] = useState(!!reservation.fullRental);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const ends = halfHours(toTime(toMinutes(time) + ROOM_MIN_MINUTES), ROOM_CLOSE);
  const starts = isRoom ? ROOM_STARTS : GROUP_STARTS;
  // 예전 데이터처럼 목록 밖 시간이면 그 시간도 보여 줍니다.
  const startOptions = starts.includes(time) ? starts : [time, ...starts];

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await updateReservationDetails({
        id: reservation.id, date, time, endTime: isRoom ? endTime : undefined, name: name.trim(), phone,
        children: Number(children), adults: Number(adults), fullRental: !isRoom && fullRental,
      });
      onSaved(`${name.trim()} 예약을 수정했습니다.`);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "예약을 수정하지 못했습니다.");
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialogRef} className="audit-dialog payroll-dialog" aria-labelledby="reservation-edit-title" onClose={onClose} onClick={(event) => event.target === event.currentTarget && onClose()}>
      <form className="audit-dialog-inner" onSubmit={save}>
        <header className="audit-dialog-head">
          <h2 id="reservation-edit-title">
            예약 수정 · {reservationTypes[reservation.type]}
            {isRoom && reservation.partyRoom && roomNameOf(reservation.partyRoom) !== "파티룸" ? ` (${roomNameOf(reservation.partyRoom)})` : ""}
          </h2>
          <button type="button" className="audit-close" aria-label="닫기" onClick={onClose}>
            <X size={18} />
          </button>
        </header>
        <div className="payroll-dialog-body">
          <div className="admin-form-grid">
            <Field label="방문 날짜">
              <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label={isRoom ? "시작 시간" : "방문 시간"}>
              <select
                value={time}
                onChange={(e) => {
                  const next = e.target.value;
                  setTime(next);
                  // 종료가 시작 + 2시간보다 빠르면 맞춰 줍니다.
                  if (isRoom && toMinutes(endTime) - toMinutes(next) < ROOM_MIN_MINUTES) setEndTime(toTime(toMinutes(next) + ROOM_MIN_MINUTES));
                }}
              >
                {startOptions.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </Field>
            {isRoom && (
              <Field label="종료 시간">
                <select value={endTime} onChange={(e) => setEndTime(e.target.value)}>
                  {(ends.includes(endTime) ? ends : [endTime, ...ends]).map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Field label="예약자 이름(단체명)">
              <input required maxLength={20} value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="휴대폰 번호">
              <input required type="tel" inputMode="numeric" value={phone} onChange={(e) => setPhone(formatMobilePhone(e.target.value))} />
            </Field>
            <Field label="어린이 (명)">
              <input required inputMode="numeric" value={children} onChange={(e) => /^\d{0,3}$/.test(e.target.value) && setChildren(e.target.value)} />
            </Field>
            <Field label="보호자 (명)">
              <input required inputMode="numeric" value={adults} onChange={(e) => /^\d{0,2}$/.test(e.target.value) && setAdults(e.target.value)} />
            </Field>
          </div>
          {!isRoom && (
            <label className="admin-checkbox">
              <input type="checkbox" checked={fullRental} onChange={(e) => setFullRental(e.target.checked)} />
              전체 대관 (예약 달력에 &lsquo;전체 대관&rsquo;으로 표시)
            </label>
          )}
          <p className="admin-hint">바꾼 날짜·시간에 정원(어린이 200명)이나 파티룸 예약이 겹치면 저장되지 않아요. 예약 종류는 바꿀 수 없어요.</p>
          {error && (
            <p className="admin-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <footer className="payroll-dialog-foot">
          <button type="button" className="admin-secondary" onClick={onClose} disabled={busy}>
            닫기
          </button>
          <button type="submit" className="admin-primary" disabled={busy}>
            <Save size={15} /> {busy ? "저장 중…" : "수정 저장"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
