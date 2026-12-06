"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { type AttendanceDay, type AttendanceEntry, attendanceStatuses, formatMinutes, needsTime, workedMinutes } from "../lib/attendance";
import { fixedShift, monthDates, type Staff } from "../lib/staff";

const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
// 직원마다 같은 색을 써서 달력에서 한눈에 구분되게 합니다.
const COLORS = ["#7c5cbf", "#c0577f", "#2f8f83", "#c7802e", "#3d74b8", "#8a6d2f", "#5f8f3a", "#b0476a"];
const shiftMonth = (month: string, offset: number) => {
  const date = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + offset, 1));
  return date.toISOString().slice(0, 7);
};

type Props = {
  month: string;
  today: string;
  selected: string;
  days: Record<string, AttendanceDay>;
  staff: Staff[];
  loading: boolean;
  /** 날짜를 누르면 그날 표 입력으로 이동 */
  onPick: (date: string) => void;
  onMonth: (month: string) => void;
};

/** 전체 근무자 달력: 저장된 근태가 있으면 그대로, 없으면 고정 근무를 "예정"으로 보여 줍니다. */
export default function AttendanceCalendar({ month, today, selected, days, staff, loading, onPick, onMonth }: Props) {
  const dates = monthDates(month);
  const lead = new Date(`${dates[0]}T00:00:00Z`).getUTCDay();
  const colorOf = (name: string) => {
    const index = staff.findIndex((person) => person.name === name);
    return COLORS[(index >= 0 ? index : name.length) % COLORS.length];
  };
  const isManager = (name: string) => staff.some((person) => person.name === name && person.role === "manager");
  // 출근 시간 빠른 순. 휴무·결근(시간 없음)은 맨 아래, 같은 시간이면 퇴근 빠른 순 → 이름순
  const byStart = (a: AttendanceEntry, b: AttendanceEntry) =>
    Number(!needsTime(a.status)) - Number(!needsTime(b.status)) || a.start.localeCompare(b.start) || a.end.localeCompare(b.end) || a.name.localeCompare(b.name, "ko");
  const entriesOn = (date: string): { entries: AttendanceEntry[]; planned: boolean } => {
    const saved = days[date];
    if (saved) return { entries: [...saved.entries].sort(byStart), planned: false };
    return { entries: staff.flatMap((person) => fixedShift(person, date) ?? []).sort(byStart), planned: true };
  };
  const people = [...new Set(dates.flatMap((date) => entriesOn(date).entries.map((entry) => entry.name)))];

  return (
    <section className="admin-card attendance-calendar" aria-label={`${Number(month.slice(5))}월 전체 근무 달력`}>
      <div className="attendance-calendar-head">
        <button type="button" className="admin-secondary" aria-label="이전 달" onClick={() => onMonth(shiftMonth(month, -1))}>
          <ChevronLeft size={16} />
        </button>
        <strong>
          {month.slice(0, 4)}년 {Number(month.slice(5))}월
        </strong>
        <button type="button" className="admin-secondary" aria-label="다음 달" onClick={() => onMonth(shiftMonth(month, 1))}>
          <ChevronRight size={16} />
        </button>
        {loading && <span className="admin-pill">불러오는 중…</span>}
      </div>
      {people.length > 0 && (
        <div className="attendance-calendar-legend" aria-label="직원 색상">
          {people.map((name) => (
            <span key={name}>
              <i style={{ background: colorOf(name) }} />
              {name}
              {isManager(name) && <small>매니저</small>}
            </span>
          ))}
          <span className="is-planned-legend">점선 = 예정(저장 전)</span>
        </div>
      )}
      <div className="attendance-calendar-scroll">
        <div className="attendance-calendar-grid">
          {weekdays.map((day, index) => (
            <span key={day} className={`attendance-calendar-weekday ${index === 0 ? "sun" : index === 6 ? "sat" : ""}`}>
              {day}
            </span>
          ))}
          {Array.from({ length: lead }, (_, index) => (
            <span key={`blank-${index}`} />
          ))}
          {dates.map((date) => {
            const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
            const { entries, planned } = entriesOn(date);
            const working = entries.filter((entry) => needsTime(entry.status));
            const minutes = working.reduce((sum, entry) => sum + workedMinutes(entry), 0);
            return (
              <button
                type="button"
                key={date}
                className={`attendance-calendar-day ${planned ? "is-planned" : ""} ${date === today ? "is-today" : ""} ${date === selected ? "is-selected" : ""} ${weekday === 0 ? "sun" : weekday === 6 ? "sat" : ""}`}
                onClick={() => onPick(date)}
                aria-label={`${Number(date.slice(8))}일 ${working.length}명 근무${planned ? " (예정)" : ""} — 눌러서 입력`}
              >
                <span className="attendance-calendar-date">
                  {Number(date.slice(8))}
                  {working.length > 0 && <small>{working.length}명</small>}
                </span>
                <span className="attendance-calendar-entries">
                  {entries.map((entry, index) => (
                    <span
                      key={`${entry.name}-${index}`}
                      className={`attendance-calendar-entry status-${entry.status} ${isManager(entry.name) ? "is-manager" : ""}`}
                      // 매니저: 직원 색 배경 / 크루: 왼쪽 색 줄
                      style={isManager(entry.name) ? { background: colorOf(entry.name), borderLeftColor: colorOf(entry.name) } : { borderLeftColor: colorOf(entry.name) }}
                    >
                      <b>{entry.name}</b>
                      {needsTime(entry.status) ? (
                        <em>
                          {entry.start}-{entry.end}
                          {entry.status !== "work" && ` ${attendanceStatuses[entry.status]}`}
                        </em>
                      ) : (
                        <em>{attendanceStatuses[entry.status]}</em>
                      )}
                    </span>
                  ))}
                </span>
                {minutes > 0 && <span className="attendance-calendar-total">{formatMinutes(minutes)}</span>}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
