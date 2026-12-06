"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarCheck, CalendarDays, ChevronLeft, Table2, ChevronRight, ClipboardCopy, Clock3, Plus, RotateCcw, Save, Trash2, UserPlus } from "lucide-react";
import {
  type AttendanceDay,
  type AttendanceEntry,
  type AttendanceStatus,
  attendanceStatuses,
  formatMinutes,
  koreaDate,
  MAX_ENTRIES,
  needsTime,
  shiftDate,
  summarizeStaff,
  workedMinutes,
} from "../lib/attendance";
import { fixedShift, shiftOn, type Staff, taxTypes, weekdayOf, won } from "../lib/staff";
import { calculatePay, monthlyBase, type PayBreakdown } from "../lib/payroll";
import { EmptyState } from "./admin-ui";
import AttendanceCalendar from "./attendance-calendar";

type Defaults = { start: string; end: string; breakMinutes: number };
const COLUMNS = ["name", "status", "start", "end", "breakMinutes", "note"] as const;
const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
const rowId = () => `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const monthStart = (date: string) => `${date.slice(0, 7)}-01`;
const monthEnd = (date: string) => shiftDate(`${shiftDate(monthStart(date), 32).slice(0, 7)}-01`, -1);
const dateLabel = (date: string) => `${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일 (${weekdays[new Date(`${date}T00:00:00Z`).getUTCDay()]})`;
const blankRow = (defaults: Defaults, name = ""): AttendanceEntry => ({ id: rowId(), name, status: "work", start: defaults.start, end: defaults.end, breakMinutes: defaults.breakMinutes, note: "" });
const clone = (entries: AttendanceEntry[]) => entries.map((entry) => ({ ...entry }));
/** 그 날짜 요일의 고정 근무 시간으로 행을 만듭니다(요일별 시간 반영). */
const fromStaff = (person: Staff, date: string): AttendanceEntry => ({ id: rowId(), name: person.name, status: "work", ...shiftOn(person, weekdayOf(date)), note: "" });
/** Staff employed on this date whose fixed weekdays include it, in their fixed hours. */
const scheduledFor = (date: string, staff: Staff[]) =>
  staff.flatMap((person) => {
    const shift = fixedShift(person, date);
    return shift ? [{ ...shift, id: rowId() }] : [];
  });

/** canSeePay=false(매니저): 급여·기본급·공제 등 금액은 보이지 않고 근무시간·지각·조퇴·결근만 보입니다. */
export default function AttendancePanel({ canSeePay }: { canSeePay: boolean }) {
  const router = useRouter();
  const [today] = useState(koreaDate);
  const [date, setDate] = useState(today);
  // 표 입력 / 전체 근무자 달력 전환
  const [view, setView] = useState<"table" | "calendar">("table");
  const [days, setDays] = useState<Record<string, AttendanceDay>>({});
  const [loadedMonths, setLoadedMonths] = useState<string[]>([]);
  const [rows, setRows] = useState<AttendanceEntry[]>([]);
  const [saved, setSaved] = useState("[]");
  const [staff, setStaff] = useState<Staff[]>([]);
  const staffRequest = useRef<Promise<Staff[]> | null>(null);
  const [defaults, setDefaults] = useState<Defaults>({ start: "09:30", end: "21:00", breakMinutes: 60 });
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState("local");
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const tableRef = useRef<HTMLTableElement>(null);
  const focusTarget = useRef<{ row: number; column: number } | null>(null);
  const month = date.slice(0, 7);
  const loading = !loadedMonths.includes(month) && !error;
  const revision = days[date]?.revision ?? 0;
  const filledRows = rows.filter((row) => row.name.trim());
  const dirty = JSON.stringify(filledRows) !== saved;

  // A saved day shows what was saved; an unsaved day starts from each staff member's fixed weekday schedule.
  const showDay = useCallback((target: string, source: Record<string, AttendanceDay>, people: Staff[]) => {
    const entries = source[target] ? clone(source[target].entries) : scheduledFor(target, people);
    setRows(entries);
    setSaved(JSON.stringify(entries));
  }, []);

  const handleUnauthorized = useCallback(
    (response: Response) => {
      if (response.status !== 401) return false;
      router.replace("/admin/login");
      router.refresh();
      return true;
    },
    [router],
  );

  // Staff is fetched once; a failure only disables auto-fill, attendance still works by hand.
  const loadStaff = useCallback(() => {
    staffRequest.current ??= fetch("/api/admin/staff", { cache: "no-store" })
      .then(async (response) => {
        if (handleUnauthorized(response)) return [];
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        return result.staff as Staff[];
      })
      .catch((error) => {
        setError(`직원 정보를 불러오지 못해 고정 근무자를 자동으로 채우지 못했습니다. ${error instanceof Error ? error.message : ""}`);
        return [];
      })
      .then((list) => {
        setStaff(list);
        return list;
      });
    return staffRequest.current;
  }, [handleUnauthorized]);

  // Load the selected month plus the 45 days before it, so "previous workday" can be copied across a month boundary.
  useEffect(() => {
    if (loadedMonths.includes(month)) return;
    const controller = new AbortController();
    Promise.all([
      fetch(`/api/admin/attendance?from=${shiftDate(monthStart(date), -45)}&to=${monthEnd(date)}`, { cache: "no-store", signal: controller.signal }),
      loadStaff(),
    ])
      .then(async ([response, people]) => {
        if (handleUnauthorized(response)) return;
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        if (controller.signal.aborted) return;
        setMode(result.mode);
        setLoadedMonths((current) => [...current, month]);
        const loaded: Record<string, AttendanceDay> = Object.fromEntries((result.days as AttendanceDay[]).map((day) => [day.date, day]));
        setDays((current) => ({ ...current, ...loaded }));
        showDay(date, loaded, people);
      })
      .catch((error) => {
        if (error.name !== "AbortError") setError(error.message);
      });
    return () => controller.abort();
  }, [month, date, loadedMonths, showDay, handleUnauthorized, loadStaff]);

  useEffect(() => {
    const target = focusTarget.current;
    if (!target) return;
    focusTarget.current = null;
    tableRef.current?.querySelector<HTMLElement>(`[data-row="${target.row}"][data-col="${target.column}"]`)?.focus();
  }, [rows]);

  /** 날짜 이동. 저장 안 한 입력이 있어 사용자가 취소하면 false. */
  function openDate(next: string) {
    if (!next || next === date) return true;
    if (dirty && !window.confirm("저장하지 않은 근태 입력이 있습니다. 이동하면 입력 내용이 사라집니다. 이동할까요?")) return false;
    setDate(next);
    setError("");
    setFeedback("");
    showDay(next, days, staff);
    return true;
  }

  function update(index: number, patch: Partial<AttendanceEntry>) {
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));
    setFeedback("");
  }

  function addRows(names: string[] = [""], focus = true) {
    setRows((current) => {
      const room = MAX_ENTRIES - current.length;
      if (room <= 0) {
        setError(`하루 최대 ${MAX_ENTRIES}명까지 입력할 수 있습니다.`);
        return current;
      }
      if (focus) focusTarget.current = { row: current.length, column: names[0] ? 2 : 0 };
      return [
        ...current,
        ...names.slice(0, room).map((name) => {
          const person = staff.find((item) => item.name === name);
          return person ? fromStaff(person, date) : blankRow(defaults, name);
        }),
      ];
    });
  }

  const knownStaff = useMemo(() => {
    const names = new Set<string>(staff.filter((person) => person.active).map((person) => person.name));
    const retired = new Set(staff.filter((person) => !person.active).map((person) => person.name));
    Object.values(days)
      .sort((a, b) => b.date.localeCompare(a.date))
      .forEach((day) => day.entries.forEach((entry) => !retired.has(entry.name) && names.add(entry.name)));
    return [...names];
  }, [days, staff]);

  function addScheduled() {
    const existing = new Set(rows.map((row) => row.name.trim()));
    const scheduled = scheduledFor(date, staff).filter((row) => !existing.has(row.name));
    if (!scheduled.length) {
      setFeedback(staff.length ? `${dateLabel(date)} 고정 근무자가 모두 표에 있습니다.` : "직원 관리에 등록된 직원이 없습니다.");
      return;
    }
    setRows((current) => [...current.filter((row) => row.name.trim()), ...scheduled].slice(0, MAX_ENTRIES));
    setFeedback(`${dateLabel(date)} 고정 근무자 ${scheduled.length}명을 추가했습니다.`);
  }
  const missingStaff = knownStaff.filter((name) => !rows.some((row) => row.name.trim() === name));

  function copyPreviousDay() {
    const previous = Object.values(days)
      .filter((day) => day.date < date && day.entries.length)
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    if (!previous) {
      setFeedback("최근 45일 안에 저장된 근무일이 없습니다.");
      return;
    }
    const existing = new Set(rows.map((row) => row.name.trim()).filter(Boolean));
    const copied = previous.entries
      .filter((entry) => !existing.has(entry.name))
      .map((entry) => ({ ...entry, id: rowId(), note: "", ...(needsTime(entry.status) ? {} : { status: "work" as const, start: defaults.start, end: defaults.end, breakMinutes: defaults.breakMinutes }) }));
    setRows((current) => [...current.filter((row) => row.name.trim()), ...copied].slice(0, MAX_ENTRIES));
    setFeedback(`${dateLabel(previous.date)} 명단 ${copied.length}명을 불러왔습니다. 시간 확인 후 저장해 주세요.`);
  }

  function applyDefaults() {
    const count = rows.filter((row) => needsTime(row.status)).length;
    setRows((current) =>
      current.map((row) => (needsTime(row.status) ? { ...row, start: defaults.start, end: defaults.end, breakMinutes: defaults.breakMinutes } : row)),
    );
    setFeedback(`근무 상태인 ${count}명에게 기본 시간(${defaults.start}~${defaults.end}, 휴게 ${defaults.breakMinutes}분)을 적용했습니다.`);
  }

  const [filling, setFilling] = useState(false);
  async function fillMonth() {
    if (filling || loading) return;
    if (dirty && !window.confirm("저장하지 않은 입력이 있습니다. 일괄 저장 후 이 날짜는 저장된 내용으로 다시 불러옵니다. 계속할까요?")) return;
    if (!window.confirm(`${Number(month.slice(5))}월 중 아직 저장되지 않은 날을 직원별 고정 근무(입사일 이후)로 모두 저장합니다. 이미 저장한 날은 바뀌지 않습니다. 진행할까요?`)) return;
    setFilling(true);
    setError("");
    setFeedback("");
    try {
      const response = await fetch("/api/admin/attendance", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ month }) });
      if (handleUnauthorized(response)) return;
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      const next = { ...days };
      for (const key of Object.keys(next)) if (key.startsWith(month)) delete next[key];
      for (const day of result.days as AttendanceDay[]) next[day.date] = day;
      setDays(next);
      showDay(date, next, staff);
      setFeedback(
        result.created
          ? `${Number(month.slice(5))}월 고정 근무 ${result.created}일을 저장했습니다. 일정이 바뀐 날만 골라 수정해 주세요.`
          : "새로 저장할 날이 없습니다. 이미 모두 저장되었거나 고정 근무 요일이 등록된 직원이 없습니다.",
      );
    } catch (error) {
      setError(error instanceof Error ? error.message : "일괄 저장하지 못했습니다.");
    } finally {
      setFilling(false);
    }
  }

  async function save() {
    if (saving || loading) return;
    setSaving(true);
    setError("");
    setFeedback("");
    try {
      const response = await fetch("/api/admin/attendance", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, entries: filledRows, expectedRevision: revision }),
      });
      if (handleUnauthorized(response)) return;
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setMode(result.mode);
      const next = { ...days };
      delete next[date];
      for (const day of result.days as AttendanceDay[]) next[day.date] = day;
      // Saving an empty list clears the day; keep it empty instead of re-filling the fixed schedule.
      next[date] ??= { date, entries: [], revision: 0, updatedAt: "" };
      setDays(next);
      showDay(date, next, staff);
      setFeedback(`${dateLabel(date)} 근태 ${filledRows.length}명을 저장했습니다.`);
    } catch (error) {
      setError(error instanceof Error ? error.message : "저장하지 못했습니다.");
    } finally {
      setSaving(false);
    }
  }

  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void saveRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Spreadsheet-style: Enter moves down the same column, and adds a row from the last one.
  function onCellKeyDown(event: React.KeyboardEvent<HTMLElement>, row: number, column: number) {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (row < rows.length - 1) {
      tableRef.current?.querySelector<HTMLElement>(`[data-row="${row + 1}"][data-col="${column}"]`)?.focus();
      return;
    }
    addRows([""], false);
    focusTarget.current = { row: row + 1, column: 0 };
  }

  const totalMinutes = rows.reduce((sum, row) => sum + (row.name.trim() ? workedMinutes(row) : 0), 0);
  const working = rows.filter((row) => row.name.trim() && needsTime(row.status)).length;
  // Pay uses each person's current wage and 신고 유형 from 직원 관리; names not registered there have no wage.
  // The 6 days before the month are included so the first week's 주휴수당 sees the whole Mon–Sun week.
  const payFrom = shiftDate(monthStart(date), -6);
  const payRecords = Object.values(days).filter((day) => day.date >= payFrom && day.date <= monthEnd(date));
  const worked = summarizeStaff(Object.values(days), monthStart(date), monthEnd(date));
  // Salaried managers are paid even without attendance rows, so list everyone employed this month.
  const salaried = staff
    .filter((person) => person.role === "manager" && monthlyBase(person, month).employed > 0 && !worked.some((item) => item.name === person.name))
    .map((person) => ({ name: person.name, days: 0, minutes: 0, late: 0, early: 0, absent: 0, off: 0 }));
  const summary = [...worked, ...salaried].map((item) => {
    const person = staff.find((candidate) => candidate.name === item.name);
    const pay: PayBreakdown | null = person
      ? calculatePay(
          payRecords.flatMap((day) => {
            const entry = day.entries.find((candidate) => candidate.name === item.name);
            return entry ? [{ date: day.date, minutes: workedMinutes(entry), absent: entry.status === "absent" }] : [];
          }),
          month,
          person,
        )
      : null;
    return { ...item, person, pay };
  });
  const monthMinutes = summary.reduce((sum, item) => sum + item.minutes, 0);
  const total = (key: "basePay" | "weeklyHolidayPay" | "gross" | "totalDeduction" | "net") => summary.reduce((sum, item) => sum + (item.pay?.[key] ?? 0), 0);
  const monthPay = total("gross");
  const monthNet = total("net");
  const unregistered = summary.filter((item) => !item.person && item.minutes > 0).length;
  const monthLabel = `${Number(month.slice(5))}월`;
  const cell = (row: number, column: (typeof COLUMNS)[number]) => {
    const index = COLUMNS.indexOf(column);
    return { "data-row": row, "data-col": index, onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => onCellKeyDown(event, row, index) };
  };

  return (
    <div className="attendance-workspace">
      <div className="admin-tip">
        <Clock3 size={17} />
        <span>
          {mode === "supabase" ? "Supabase에 근태가 저장됩니다." : "현재 근태는 개발 서버의 .local-data 파일에 저장됩니다. Supabase 연결 후 공용 DB로 전환됩니다."}{" "}
          Enter로 아래 칸 이동 · 마지막 행에서 Enter는 행 추가 · Ctrl/⌘+S 저장
        </span>
      </div>
      {error && (
        <p className="admin-error" role="alert">
          {error}
        </p>
      )}
      {feedback && (
        <p className="admin-feedback" role="status">
          {feedback}
        </p>
      )}

      <div className={`attendance-stats ${canSeePay ? "" : "is-compact"}`} aria-label={`${monthLabel} 근무 요약`}>
        {canSeePay && (
          <>
            <div className="is-total">
              <span>{monthLabel} 총 급여 (세전 · 주휴 포함)</span>
              <strong>{won(monthPay)}</strong>
            </div>
            <div>
              <span>{monthLabel} 실지급 합계 (공제 후)</span>
              <strong>{won(monthNet)}</strong>
            </div>
          </>
        )}
        <div>
          <span>
            {monthLabel} 총 근무 · {summary.filter((item) => item.days).length}명
          </span>
          <strong>{formatMinutes(monthMinutes)}</strong>
        </div>
        <div>
          <span>{dateLabel(date)} 근무</span>
          <strong>
            {working}명 · {formatMinutes(totalMinutes)}
          </strong>
        </div>
      </div>

      <div className="attendance-view-toggle" role="tablist" aria-label="근태 보기">
        <button type="button" role="tab" aria-selected={view === "table"} className={view === "table" ? "is-active" : ""} onClick={() => setView("table")}>
          <Table2 size={16} /> 표 입력
        </button>
        <button type="button" role="tab" aria-selected={view === "calendar"} className={view === "calendar" ? "is-active" : ""} onClick={() => setView("calendar")}>
          <CalendarDays size={16} /> 근무 달력
        </button>
      </div>

      {view === "calendar" && (
        <AttendanceCalendar
          month={month}
          today={today}
          selected={date}
          days={days}
          staff={staff}
          loading={loading}
          onPick={(next) => {
            if (openDate(next)) setView("table");
          }}
          onMonth={(next) => openDate(`${next}-01`)}
        />
      )}

      {view === "table" && (
      <section className="admin-card attendance-entry">
        <div className="attendance-toolbar">
          <div className="attendance-date">
            <button type="button" className="admin-secondary" aria-label="이전 날짜" onClick={() => openDate(shiftDate(date, -1))}>
              <ChevronLeft size={16} />
            </button>
            <input type="date" aria-label="근무일" value={date} min="2000-01-01" max={shiftDate(today, 62)} onChange={(event) => openDate(event.target.value)} />
            <button type="button" className="admin-secondary" aria-label="다음 날짜" onClick={() => openDate(shiftDate(date, 1))}>
              <ChevronRight size={16} />
            </button>
            <strong>{dateLabel(date)}</strong>
            {date !== today && (
              <button type="button" className="admin-secondary" onClick={() => openDate(today)}>
                오늘
              </button>
            )}
            <span className={`admin-pill ${dirty || (!revision && rows.length) ? "is-unsaved" : ""}`}>{dirty ? "저장 안 됨" : revision ? "저장됨" : rows.length ? "고정 근무 자동 · 미저장" : "새 기록"}</span>
          </div>
          <div className="attendance-defaults" role="group" aria-label="기본 근무 시간">
            <span>기본</span>
            <input type="time" step={60} aria-label="기본 출근" value={defaults.start} onChange={(event) => setDefaults({ ...defaults, start: event.target.value })} />
            <i>~</i>
            <input type="time" step={60} aria-label="기본 퇴근" value={defaults.end} onChange={(event) => setDefaults({ ...defaults, end: event.target.value })} />
            <label>
              휴게
              <input
                type="number"
                min={0}
                max={600}
                step={1}
                aria-label="기본 휴게(분)"
                value={defaults.breakMinutes}
                onChange={(event) => setDefaults({ ...defaults, breakMinutes: Math.max(0, Math.min(600, Number(event.target.value) || 0)) })}
              />
              분
            </label>
            <button type="button" className="admin-secondary" onClick={applyDefaults} disabled={!rows.length}>
              전체 적용
            </button>
          </div>
        </div>

        <div className="attendance-actions">
          <button type="button" className="admin-primary" onClick={fillMonth} disabled={loading || filling}>
            <CalendarCheck size={15} /> {filling ? "저장 중…" : `${Number(month.slice(5))}월 고정 근무 일괄 저장`}
          </button>
          <button type="button" className="admin-secondary" onClick={addScheduled} disabled={loading}>
            <CalendarCheck size={15} /> 고정 근무자 불러오기
          </button>
          <button type="button" className="admin-secondary" onClick={copyPreviousDay} disabled={loading}>
            <ClipboardCopy size={15} /> 직전 근무일 명단 불러오기
          </button>
          <button type="button" className="admin-secondary" onClick={() => addRows()}>
            <Plus size={15} /> 행 추가
          </button>
          {dirty && (
            <button type="button" className="admin-secondary" onClick={() => showDay(date, days, staff)}>
              <RotateCcw size={15} /> 되돌리기
            </button>
          )}
        </div>
        {missingStaff.length > 0 && (
          <div className="attendance-staff-chips" aria-label="빠른 직원 추가">
            <UserPlus size={15} />
            {missingStaff.slice(0, 30).map((name) => (
              <button type="button" key={name} onClick={() => addRows([name])}>
                {name}
              </button>
            ))}
            {missingStaff.length > 1 && (
              <button type="button" className="all" onClick={() => addRows(missingStaff)}>
                모두 추가
              </button>
            )}
          </div>
        )}

        <datalist id="attendance-staff">
          {knownStaff.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <div className="attendance-table-scroll">
          <table className="attendance-table" ref={tableRef}>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">직원</th>
                <th scope="col">상태</th>
                <th scope="col">출근</th>
                <th scope="col">퇴근</th>
                <th scope="col">휴게(분)</th>
                <th scope="col">근무</th>
                <th scope="col">메모</th>
                <th scope="col">
                  <span className="sr-only">삭제</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9}>
                    <EmptyState>근태 내역을 불러오고 있어요…</EmptyState>
                  </td>
                </tr>
              ) : !rows.length ? (
                <tr>
                  <td colSpan={9}>
                    <EmptyState>
                      이 날 고정 근무자가 없어요. <strong>행 추가</strong>나 <strong>직전 근무일 명단 불러오기</strong>로 시작해 보세요. 직원 관리에서 근무 요일을 등록하면 자동으로 채워져요.
                    </EmptyState>
                  </td>
                </tr>
              ) : (
                rows.map((row, index) => {
                  const timed = needsTime(row.status);
                  const invalid = timed && !!row.start && !!row.end && row.end <= row.start;
                  return (
                    <tr key={row.id} className={`${timed ? "" : "is-off"} ${invalid ? "is-invalid" : ""}`}>
                      <td className="attendance-index">{index + 1}</td>
                      <td>
                        <input
                          list="attendance-staff"
                          aria-label={`${index + 1}행 직원 이름`}
                          maxLength={30}
                          placeholder="이름"
                          value={row.name}
                          onChange={(event) => {
                            const person = staff.find((item) => item.name === event.target.value.trim());
                            update(index, person && row.name !== person.name ? { name: event.target.value, ...shiftOn(person, weekdayOf(date)) } : { name: event.target.value });
                          }}
                          {...cell(index, "name")}
                        />
                      </td>
                      <td>
                        <select
                          aria-label={`${index + 1}행 상태`}
                          value={row.status}
                          onChange={(event) => update(index, { status: event.target.value as AttendanceStatus })}
                          {...cell(index, "status")}
                        >
                          {Object.entries(attendanceStatuses).map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <input type="time" step={60} aria-label={`${index + 1}행 출근`} disabled={!timed} value={timed ? row.start : ""} onChange={(event) => update(index, { start: event.target.value })} {...cell(index, "start")} />
                      </td>
                      <td>
                        <input type="time" step={60} aria-label={`${index + 1}행 퇴근`} disabled={!timed} value={timed ? row.end : ""} onChange={(event) => update(index, { end: event.target.value })} {...cell(index, "end")} />
                      </td>
                      <td>
                        <input
                          type="number"
                          min={0}
                          max={600}
                          step={1}
                          aria-label={`${index + 1}행 휴게(분)`}
                          disabled={!timed}
                          value={timed ? row.breakMinutes : 0}
                          onChange={(event) => update(index, { breakMinutes: Math.max(0, Math.min(600, Number(event.target.value) || 0)) })}
                          {...cell(index, "breakMinutes")}
                        />
                      </td>
                      <td className="attendance-hours">{invalid ? "시간 확인" : timed ? formatMinutes(workedMinutes(row)) : "—"}</td>
                      <td>
                        <input aria-label={`${index + 1}행 메모`} maxLength={200} placeholder="메모" value={row.note} onChange={(event) => update(index, { note: event.target.value })} {...cell(index, "note")} />
                      </td>
                      <td>
                        <button type="button" className="attendance-remove" aria-label={`${index + 1}행 삭제`} onClick={() => setRows((current) => current.filter((_, i) => i !== index))}>
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="attendance-footer">
          <span>
            근무 <strong>{working}명</strong> · 총 <strong>{formatMinutes(totalMinutes)}</strong>
          </span>
          <button type="button" className="admin-primary" onClick={save} disabled={saving || loading || (!dirty && (revision > 0 || !filledRows.length))}>
            <Save size={16} />
            {saving ? "저장 중…" : `${dateLabel(date)} 저장`}
          </button>
        </div>
      </section>
      )}

      <section className="admin-card">
        <div className="admin-card-heading">
          <h2>{monthLabel} 직원별 근무{canSeePay ? " · 급여" : ""}</h2>
          <span>저장된 기록 기준{canSeePay ? ` · 세전 ${won(monthPay)} · 실지급 ${won(monthNet)}` : ""}</span>
        </div>
        {!summary.length ? (
          <EmptyState>이번 달 저장된 근태가 없습니다.</EmptyState>
        ) : (
          <div className="attendance-table-scroll">
            <table className="sales-table attendance-summary">
              <thead>
                <tr>
                  <th>직원</th>
                  <th>신고</th>
                  <th>근무</th>
                  {canSeePay && (
                    <>
                      <th>기본급</th>
                      <th>주휴수당</th>
                      <th>세전 합계</th>
                      <th>공제</th>
                      <th>실지급</th>
                    </>
                  )}
                  <th>지각·조퇴·결근</th>
                </tr>
              </thead>
              <tbody>
                {summary.map((item) => (
                  <tr key={item.name}>
                    <th>
                      {item.name}
                      {item.person && (
                        <small className="attendance-wage">
                          {canSeePay
                            ? item.person.role === "manager" ? `매니저 · 월급 ${won(item.person.monthlySalary)}` : `크루 · 시급 ${won(item.person.hourlyWage)}`
                            : item.person.role === "manager" ? "매니저" : "크루"}
                        </small>
                      )}
                    </th>
                    <td>{item.person ? taxTypes[item.person.taxType] : "직원 미등록"}</td>
                    <td>
                      {item.days}일 · <strong>{formatMinutes(item.minutes)}</strong>
                    </td>
                    {canSeePay && (
                    <>
                    <td>
                      {item.pay ? won(item.pay.basePay) : "—"}
                      {item.pay?.proratedDays && <small className="attendance-wage">일할 {item.pay.proratedDays.employed}/{item.pay.proratedDays.total}일</small>}
                    </td>
                    <td>{item.pay?.basis === "monthly" ? "-" : item.pay?.weeklyHolidayPay ? `${won(item.pay.weeklyHolidayPay)} (${item.pay.weeklyHolidayWeeks}주)` : "—"}</td>
                    <td>{item.pay ? won(item.pay.gross) : "—"}</td>
                    <td title={item.pay?.deductions.map((line) => `${line.label} ${won(line.amount)}`).join("\n")}>
                      {item.pay?.totalDeduction ? `- ${won(item.pay.totalDeduction)}` : "—"}
                    </td>
                    <td className="pay">{item.pay ? won(item.pay.net) : "—"}</td>
                    </>
                    )}
                    <td>{[item.late && `지각 ${item.late}`, item.early && `조퇴 ${item.early}`, item.absent && `결근 ${item.absent}`].filter(Boolean).join(" · ") || "—"}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th>합계</th>
                  <td />
                  <td>{formatMinutes(monthMinutes)}</td>
                  {canSeePay && (
                    <>
                      <td>{won(total("basePay"))}</td>
                      <td>{won(total("weeklyHolidayPay"))}</td>
                      <td>{won(monthPay)}</td>
                      <td>- {won(total("totalDeduction"))}</td>
                      <td className="pay">{won(monthNet)}</td>
                    </>
                  )}
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        {canSeePay && (
        <p className="admin-hint">
          기본급 = 크루는 근무시간 × 현재 시급, 매니저는 월급(월 중 입사·퇴사 시 재직일수로 일할 계산). 매니저는 근태 입력이 없어도 재직한 달이면 이 표와 합계에 포함됩니다. 크루 주휴수당은 월~일 한 주에 15시간 이상 근무하고 결근이 없을 때 min(주 근무시간, 40)/40 × 8시간분이며, 그 주의 일요일이 속한 달에 포함됩니다.
          공제는 직원별 신고 유형 기준(4대보험 근로자 부담분 · 3.3% · 일용직 고용보험/소득세)이고 근로소득세(간이세액)와 연장·야간수당은 빠져 있습니다. 공제 금액에 마우스를 올리면 항목별 금액이 보입니다.
          {unregistered > 0 && ` 직원 관리에 없는 이름 ${unregistered}명은 시급이 없어 합계에서 빠졌습니다.`}
        </p>
        )}
      </section>
    </div>
  );
}
