"use client";
import { useState } from "react";
import { ROOM_CLOSE, ROOM_OPEN, roomBusy } from "../lib/reservation-capacity";
import { ROOM_MIN_MINUTES, toMinutes, toTime, type Reservation } from "../lib/site-data";

/** 이용 시간을 "2시간 30분"처럼 표시합니다. */
export function durationLabel(start: string, end: string) {
  const total = toMinutes(end) - toMinutes(start);
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  return [hours ? `${hours}시간` : "", rest ? `${rest}분` : ""].filter(Boolean).join(" ");
}

const STEP = 30;

/**
 * 룸 이용 시간을 30분 칸 막대에서 고릅니다.
 * - 최소 이용은 2시간. 시작 칸을 누르면 2시간이 잡히고, 2시간을 채울 수 없는 칸은 시작으로 고를 수 없습니다.
 * - 이어서 뒤쪽 칸을 누르면 그 칸까지로 끝나는 시간이 바뀝니다(2시간 미만이 되는 칸은 비활성).
 * - 끝 시간을 고른 뒤 다시 누르면 새 시작 시간으로 고릅니다.
 */
export default function RoomTimeline({
  reservations,
  date,
  room,
  start,
  end,
  disabled,
  onChange,
}: {
  reservations: Reservation[];
  date: string;
  room: string;
  start: string;
  end: string;
  disabled?: boolean;
  onChange: (start: string, end: string) => void;
}) {
  // "end": 다음 클릭이 끝나는 시간을 바꿈 / "start": 다음 클릭이 새 시작 시간
  const [next, setNext] = useState<"start" | "end">("start");
  const open = toMinutes(ROOM_OPEN);
  const close = toMinutes(ROOM_CLOSE);
  const cells = Array.from({ length: Math.max(0, (close - open) / STEP) }, (_, i) => open + i * STEP);
  const busy = (cell: number) => roomBusy(reservations, date, room, toTime(cell), toTime(cell + STEP));
  const from = start ? toMinutes(start) : -1;
  const to = end ? toMinutes(end) : -1;

  // 시작 칸부터 막히지 않고 이어지는 마지막 시간(다음 예약 시작 또는 마감)
  const reachable = (startCell: number) => {
    let limit = startCell;
    while (limit < close && !busy(limit)) limit += STEP;
    return limit;
  };

  // 이 칸을 누르면 무엇이 되는지: 끝 시간 변경 / 새 시작 / 선택 불가
  const actionOf = (cell: number): "end" | "start" | null => {
    if (busy(cell)) return null;
    if (next === "end" && from >= 0 && cell >= from && cell + STEP <= reachable(from)) {
      return cell + STEP - from >= ROOM_MIN_MINUTES ? "end" : null;
    }
    return reachable(cell) - cell >= ROOM_MIN_MINUTES ? "start" : null;
  };

  function pick(cell: number) {
    const action = actionOf(cell);
    if (action === "end") {
      onChange(toTime(from), toTime(cell + STEP));
      setNext("start");
    } else if (action === "start") {
      onChange(toTime(cell), toTime(cell + ROOM_MIN_MINUTES));
      setNext("end");
    }
  }

  return (
    <div className="room-timeline">
      <div className="room-timeline-scroll">
        <div className="room-timeline-grid" style={{ gridTemplateColumns: `repeat(${cells.length}, var(--room-cell-width))` }}>
          {cells.map((cell) => (
            <span key={`label-${cell}`} className="room-timeline-label" aria-hidden="true">
              {cell % 60 === 0 ? `${cell / 60}시` : ""}
            </span>
          ))}
          {cells.map((cell) => {
            const taken = busy(cell);
            const action = actionOf(cell);
            const selected = from >= 0 && cell >= from && cell < to;
            const classes = ["room-cell", taken && "is-busy", !taken && !action && "is-blocked", selected && "is-selected", selected && cell === from && "is-start", selected && cell + STEP === to && "is-end", cell % 60 === 0 && "is-hour"]
              .filter(Boolean)
              .join(" ");
            return (
              <button
                key={cell}
                type="button"
                className={classes}
                disabled={disabled || !action}
                aria-pressed={selected}
                aria-label={`${toTime(cell)}~${toTime(cell + STEP)} ${taken ? "예약 있음" : selected ? "선택됨" : action === "end" ? "여기까지 이용" : action === "start" ? "여기부터 시작" : "2시간 미만이라 선택 불가"}`}
                onClick={() => pick(cell)}
              />
            );
          })}
        </div>
      </div>
      <div className="room-timeline-legend" aria-hidden="true">
        <span><i className="is-free" />예약 가능</span>
        <span><i className="is-selected" />선택한 시간</span>
        <span><i className="is-busy" />예약 있음</span>
        <span><i className="is-blocked" />선택 불가 (2시간 미만)</span>
      </div>
      <p className="room-timeline-status" aria-live="polite">
        {start && end ? (
          <>
            <strong>
              {start} – {end}
            </strong>{" "}
            ({durationLabel(start, end)})
            <span>{next === "end" ? "더 이용하려면 끝나는 칸을 눌러 주세요." : "다시 누르면 시작 시간을 새로 골라요."}</span>
          </>
        ) : (
          <span>최소 2시간 이용이에요. 시작 시간을 누르면 2시간이 선택되고, 30분 단위로 더 늘릴 수 있어요.</span>
        )}
      </p>
    </div>
  );
}
