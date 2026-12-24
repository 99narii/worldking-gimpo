import { fixedShift, type Staff } from "./staff";
export const attendanceStatuses = { work: "정상", late: "지각", early: "조퇴", absent: "결근", off: "휴무" } as const;
export type AttendanceStatus = keyof typeof attendanceStatuses;
export type AttendanceEntry = { id: string; name: string; status: AttendanceStatus; start: string; end: string; breakMinutes: number; note: string };
export type AttendanceDay = { date: string; entries: AttendanceEntry[]; revision: number; updatedAt: string };
/** One day of an employee's own schedule (/schedule). planned = from the fixed schedule, not yet saved by the manager. */
export type ScheduleDay = { date: string; status: AttendanceStatus; start: string; end: string; minutes: number; planned: boolean; note: string };
export type StaffSummary = { name: string; days: number; minutes: number; late: number; early: number; absent: number; off: number };

export const MAX_ENTRIES = 100;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function koreaDate() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
export function shiftDate(value: string, days: number) {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** Worked minutes for one row. Absence/day-off and incomplete rows count as 0. */
export function workedMinutes(entry: Pick<AttendanceEntry, "status" | "start" | "end" | "breakMinutes">) {
  if (entry.status === "absent" || entry.status === "off" || !TIME.test(entry.start) || !TIME.test(entry.end)) return 0;
  return Math.max(0, toMinutes(entry.end) - toMinutes(entry.start) - entry.breakMinutes);
}
export function formatMinutes(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}시간 ${rest}분` : `${hours}시간`;
}
export const needsTime = (status: AttendanceStatus) => status !== "absent" && status !== "off";

export function validateAttendanceDay(input: unknown): { date: string; entries: AttendanceEntry[]; expectedRevision: number } {
  if (!input || typeof input !== "object") throw new Error("근태 입력값을 확인해 주세요.");
  const value = input as Record<string, unknown>;
  if (!validDate(value.date) || value.date < "2000-01-01" || value.date > shiftDate(koreaDate(), 62))
    throw new Error("근무일은 2000년 이후부터 오늘로부터 두 달 이내로 선택해 주세요.");
  if (!Array.isArray(value.entries) || value.entries.length > MAX_ENTRIES) throw new Error(`하루 최대 ${MAX_ENTRIES}명까지 입력할 수 있습니다.`);
  if (!Number.isSafeInteger(value.expectedRevision) || Number(value.expectedRevision) < 0)
    throw new Error("근태 수정 버전이 올바르지 않습니다. 다시 불러와 주세요.");
  const names = new Set<string>();
  const entries = value.entries.map((raw, index): AttendanceEntry => {
    const row = (raw ?? {}) as Record<string, unknown>;
    const label = `${index + 1}행`;
    const name = typeof row.name === "string" ? row.name.trim() : "";
    if (!name || name.length > 30) throw new Error(`${label}: 직원 이름을 30자 이내로 입력해 주세요.`);
    if (names.has(name)) throw new Error(`${label}: '${name}' 직원이 중복 입력되었습니다.`);
    names.add(name);
    if (typeof row.status !== "string" || !(row.status in attendanceStatuses)) throw new Error(`${label}: 근무 상태를 선택해 주세요.`);
    const status = row.status as AttendanceStatus;
    const start = typeof row.start === "string" ? row.start : "";
    const end = typeof row.end === "string" ? row.end : "";
    const breakMinutes = Number(row.breakMinutes);
    if (!Number.isSafeInteger(breakMinutes) || breakMinutes < 0 || breakMinutes > 600) throw new Error(`${label}: 휴게 시간은 0~600분으로 입력해 주세요.`);
    if (needsTime(status)) {
      if (!TIME.test(start) || !TIME.test(end)) throw new Error(`${label}: ${name}님의 출근·퇴근 시간을 입력해 주세요.`);
      if (toMinutes(end) <= toMinutes(start)) throw new Error(`${label}: ${name}님의 퇴근 시간이 출근 시간보다 늦어야 합니다.`);
      if (toMinutes(end) - toMinutes(start) < breakMinutes) throw new Error(`${label}: ${name}님의 휴게 시간이 근무 시간보다 깁니다.`);
    }
    const note = typeof row.note === "string" ? row.note.trim() : "";
    if (note.length > 200) throw new Error(`${label}: 메모는 200자 이내로 입력해 주세요.`);
    const id = typeof row.id === "string" && /^[\w-]{1,64}$/.test(row.id) ? row.id : `row-${index}`;
    return needsTime(status) ? { id, name, status, start, end, breakMinutes, note } : { id, name, status, start: "", end: "", breakMinutes: 0, note };
  });
  return { date: value.date, entries, expectedRevision: Number(value.expectedRevision) };
}

export function summarizeStaff(days: AttendanceDay[], from: string, to: string): StaffSummary[] {
  const result = new Map<string, StaffSummary>();
  for (const day of days) {
    if (day.date < from || day.date > to) continue;
    for (const entry of day.entries) {
      const item = result.get(entry.name) ?? { name: entry.name, days: 0, minutes: 0, late: 0, early: 0, absent: 0, off: 0 };
      if (needsTime(entry.status)) item.days += 1;
      item.minutes += workedMinutes(entry);
      if (entry.status !== "work") item[entry.status] += 1;
      result.set(entry.name, item);
    }
  }
  return [...result.values()].sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name, "ko"));
}

/**
 * 하루 근태 줄을 직원의 새 고정 근무에 맞춥니다(직원 관리 "앞으로 일정 모두 수정").
 * 정상 근무 줄은 새 시간으로 바꾸거나(근무 요일이 아니면 뺌), 휴무·결근 등은 그대로, 새 근무 요일이면 추가합니다.
 */
export function rescheduleEntries(entries: AttendanceEntry[], person: Staff, previousName: string, date: string): AttendanceEntry[] {
  const shift = fixedShift(person, date);
  const index = entries.findIndex((entry) => entry.name === person.name || entry.name === previousName);
  const current = index >= 0 ? entries[index] : null;
  if (current && current.status === "work") {
    return shift
      ? entries.map((entry, i) => (i === index ? { ...entry, name: person.name, start: shift.start, end: shift.end, breakMinutes: shift.breakMinutes } : entry))
      : entries.filter((_, i) => i !== index);
  }
  if (current && current.name !== person.name) return entries.map((entry, i) => (i === index ? { ...entry, name: person.name } : entry));
  if (!current && shift && entries.length < MAX_ENTRIES) return [...entries, shift];
  return entries;
}
