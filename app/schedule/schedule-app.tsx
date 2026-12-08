"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Crown, FileCheck2, FileClock, LogOut, ReceiptText } from "lucide-react";
import { attendanceStatuses, formatMinutes, koreaDate, type ScheduleDay } from "../lib/attendance";
import { type StaffRole, taxTypes, type TaxType, won } from "../lib/staff";
import type { PayBreakdown } from "../lib/payroll";
import PayslipDialog from "./payslip-dialog";

type Schedule = { account: { bank: string; number: string; holder: string } | null; name: string; month: string; days: ScheduleDay[]; hourlyWage: number; monthlySalary: number; role: StaffRole; taxType: TaxType; pay: PayBreakdown; minutes: number; workDays: number; contract: { signed: boolean; signedAt: string } };
const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
const shiftMonth = (month: string, offset: number) => {
  const date = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + offset, 1));
  return date.toISOString().slice(0, 7);
};

function Login({ onDone }: { onDone: () => void }) {
  const [birth, setBirth] = useState("");
  const [name, setName] = useState("");
  const [needName, setNeedName] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function submit(value = birth) {
    if (busy || value.length !== 6) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/schedule/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ birth: value, ...(needName ? { name } : {}) }),
      });
      const result = await response.json();
      if (response.status === 409 && result.needName) {
        // 안내 문구 없이 이름 입력칸만 보여 줍니다.
        setNeedName(true);
        return;
      }
      if (!response.ok) throw new Error(result.error);
      onDone();
    } catch (error) {
      setError(error instanceof Error ? error.message : "로그인하지 못했습니다.");
      if (!needName) {
        setBirth("");
        inputRef.current?.focus();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="schedule-login">
      <form
        className="schedule-login-card"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <Link href="/" className="schedule-brand">
          <Crown size={26} fill="currentColor" />
          <span>
            WORLD<b>KING</b>
          </span>
        </Link>
        <h1>내 근무 일정</h1>
        <p>생년월일 6자리를 입력하면 내 일정과 예상 급여를 볼 수 있어요.</p>
        <label className="schedule-birth">
          <span className="sr-only">생년월일 6자리</span>
          <input
            ref={inputRef}
            autoFocus
            inputMode="numeric"
            autoComplete="off"
            maxLength={6}
            placeholder="911212"
            aria-describedby="schedule-login-error"
            value={birth}
            onChange={(event) => {
              const value = event.target.value.replace(/\D/g, "").slice(0, 6);
              setBirth(value);
              setError("");
              // 생년월일을 고치면 이름 확인 단계를 처음부터 다시 합니다.
              if (needName && value !== birth) {
                setNeedName(false);
                setName("");
              }
              if (value.length === 6 && !needName) void submit(value);
            }}
          />
        </label>
        {needName && (
          <label className="schedule-name">
            <span>이름</span>
            <input autoFocus maxLength={30} value={name} onChange={(event) => setName(event.target.value)} placeholder="홍길동" autoComplete="name" />
          </label>
        )}
        <p id="schedule-login-error" className="schedule-error" role="alert">
          {error}
        </p>
        <button type="submit" disabled={busy || birth.length !== 6 || (needName && !name.trim())}>
          {busy ? "확인 중…" : "내 일정 보기"}
        </button>
      </form>
    </main>
  );
}

function DayCell({ day, today }: { day: ScheduleDay; today: string }) {
  const weekday = new Date(`${day.date}T00:00:00Z`).getUTCDay();
  const working = day.status !== "off" && day.status !== "absent";
  return (
    <div
      className={`schedule-day ${working ? "is-work" : "is-off"} ${day.planned ? "is-planned" : ""} ${day.date === today ? "is-today" : ""} ${weekday === 0 ? "sun" : weekday === 6 ? "sat" : ""}`}
      aria-label={`${Number(day.date.slice(8))}일 ${working ? `${day.start}부터 ${day.end}까지` : attendanceStatuses[day.status]}${day.planned ? " (예정)" : ""}`}
    >
      <span className="schedule-date">{Number(day.date.slice(8))}</span>
      {working ? (
        <span className="schedule-shift">
          <b>{day.start}</b>
          <i>-</i>
          <b>{day.end}</b>
          {day.status !== "work" && <em>{attendanceStatuses[day.status]}</em>}
        </span>
      ) : (
        <span className="schedule-off">{day.status === "absent" ? "결근" : "OFF"}</span>
      )}
    </div>
  );
}

export default function ScheduleApp() {
  const [today] = useState(koreaDate);
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  const [state, setState] = useState<"loading" | "login" | "ready">("loading");
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [payslipOpen, setPayslipOpen] = useState(false);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/schedule?month=${month}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (response.status === 401) {
          setState("login");
          return;
        }
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        setSchedule(result);
        setError("");
        setState("ready");
      })
      .catch((error) => {
        if (error.name === "AbortError") return;
        setError(error.message);
        setState((current) => (current === "loading" ? "ready" : current));
      });
    return () => controller.abort();
  }, [month, version]);

  if (state === "login") return <Login onDone={reload} />;

  const days = schedule?.month === month ? schedule.days : [];
  const lead = days.length ? new Date(`${days[0].date}T00:00:00Z`).getUTCDay() : 0;
  const hasPlanned = days.some((day) => day.planned && day.minutes > 0);

  return (
    <main className="schedule-page">
      <header className="schedule-header">
        <Link href="/" className="schedule-brand">
          <Crown size={22} fill="currentColor" />
          <span>
            WORLD<b>KING</b>
          </span>
        </Link>
        <button
          type="button"
          className="schedule-logout"
          onClick={async () => {
            await fetch("/api/schedule/logout", { method: "POST" });
            setSchedule(null);
            setState("login");
          }}
        >
          <LogOut size={15} /> 로그아웃
        </button>
      </header>

      <section className="schedule-hero">
        {schedule ? (
          <>
            <h1>
              <b>{schedule.name}</b>님, 안녕하세요 <span aria-hidden="true">👋</span>
            </h1>
            <div className="schedule-hero-row">
              <div className={`schedule-tile ${schedule.contract.signed ? "is-done" : "is-todo"}`}>
                <span className="schedule-tile-icon" aria-hidden="true">
                  {schedule.contract.signed ? <FileCheck2 size={18} /> : <FileClock size={18} />}
                </span>
                <span className="schedule-tile-text">
                  <small>근로계약서</small>
                  <b>{schedule.contract.signed ? "작성 완료" : "미작성"}</b>
                </span>
              </div>
              <button type="button" className="schedule-tile is-action" onClick={() => setPayslipOpen(true)}>
                <span className="schedule-tile-icon" aria-hidden="true">
                  <ReceiptText size={18} />
                </span>
                <span className="schedule-tile-text">
                  <small>급여명세서</small>
                  <b>보기</b>
                </span>
                <ChevronRight size={18} className="schedule-tile-arrow" aria-hidden="true" />
              </button>
            </div>
            {schedule.account && (
              <p className="schedule-account-line">
                <span>급여 계좌</span> {schedule.account.bank} {schedule.account.number} <small>({schedule.account.holder})</small>
              </p>
            )}
          </>
        ) : (
          <p>일정을 불러오고 있어요…</p>
        )}
      </section>

      <section className="schedule-calendar" aria-label={`${month} 근무 달력`}>
        <div className="schedule-month">
          <button type="button" aria-label="이전 달" disabled={month <= shiftMonth(today.slice(0, 7), -1)} onClick={() => setMonth(shiftMonth(month, -1))}>
            <ChevronLeft size={20} />
          </button>
          <h1>
            {month.slice(0, 4)}년 <b>{Number(month.slice(5))}월</b>
          </h1>
          <button type="button" aria-label="다음 달" disabled={month >= shiftMonth(today.slice(0, 7), 1)} onClick={() => setMonth(shiftMonth(month, 1))}>
            <ChevronRight size={20} />
          </button>
        </div>
        {month !== today.slice(0, 7) && (
          <button type="button" className="schedule-this-month" onClick={() => setMonth(today.slice(0, 7))}>
            이번 달로
          </button>
        )}
        {error && (
          <p className="schedule-error" role="alert">
            {error}
          </p>
        )}
        <div className="schedule-grid">
          {weekdays.map((label, index) => (
            <span key={label} className={`schedule-weekday ${index === 0 ? "sun" : index === 6 ? "sat" : ""}`}>
              {label}
            </span>
          ))}
          {Array.from({ length: lead }, (_, index) => (
            <span key={`blank-${index}`} className="schedule-blank" />
          ))}
          {days.map((day) => (
            <DayCell key={day.date} day={day} today={today} />
          ))}
        </div>
        {!days.length && !error && <p className="schedule-loading">달력을 준비하고 있어요…</p>}
        <div className="schedule-legend">
          <span>
            <i className="work" /> 근무
          </span>
          <span>
            <i className="off" /> 휴무
          </span>
          {hasPlanned && (
            <span>
              <i className="planned" /> 예정 (확정 전)
            </span>
          )}
        </div>
      </section>

      {schedule && schedule.month === month && (
        <section className="schedule-pay" aria-label="예상 급여">
          <div className="schedule-pay-total">
            <span>{Number(month.slice(5))}월 예상 급여</span>
            <strong>{won(schedule.pay.net)}</strong>
            <small>
              {schedule.role === "manager" ? `매니저 · 월급 ${won(schedule.monthlySalary)}` : `크루 · 시급 ${won(schedule.hourlyWage)}`} · {taxTypes[schedule.taxType]} · 근무 {schedule.workDays}일, 총{" "}
              {formatMinutes(schedule.minutes)}
            </small>
          </div>
          <p className="schedule-pay-notice" role="note">
            <b>참고용 예상 금액이에요.</b> 실제 받는 금액(실수령액)과 다를 수 있어요. 정확한 금액은 급여명세서로 확인해 주세요.
          </p>
          <dl className="schedule-pay-lines">
            <div>
              <dt>
                {schedule.pay.basis === "monthly" ? "월급" : "근무 급여"}
                {schedule.pay.proratedDays && ` (일할 ${schedule.pay.proratedDays.employed}/${schedule.pay.proratedDays.total}일)`}
              </dt>
              <dd>{won(schedule.pay.basePay)}</dd>
            </div>
            {schedule.pay.weeklyHolidayPay > 0 && (
              <div>
                <dt>주휴수당 ({schedule.pay.weeklyHolidayWeeks}주)</dt>
                <dd>{won(schedule.pay.weeklyHolidayPay)}</dd>
              </div>
            )}
            {schedule.pay.deductions.map((item) => (
              <div key={item.label} className="is-minus">
                <dt>{item.label}</dt>
                <dd>- {won(item.amount)}</dd>
              </div>
            ))}
            <div className="is-sum">
              <dt>예상 급여{schedule.pay.deductions.length ? " (공제 후)" : ""}</dt>
              <dd>{won(schedule.pay.net)}</dd>
            </div>
          </dl>
          <ul className="schedule-pay-terms">
            <li>{schedule.role === "manager" ? "월급 기준이며, 월 중간 입사·퇴사는 근무한 날짜만큼 계산돼요." : "달력에 등록된 일정(확정 전 일정 포함) × 시급으로 계산했어요. 휴게시간은 빠져 있어요. 주휴수당은 한 주(월~일) 15시간 이상 근무하고 결근이 없을 때 포함돼요."}</li>
            <li>일정 변경, 추가 근무, 각종 수당은 반영되지 않았을 수 있어요.</li>
            <li>
              {schedule.pay.deductions.length
                ? "공제는 신고 유형별 기본 요율로 어림한 금액이라 실제 세금·4대보험 공제액과 다를 수 있어요."
                : "세금·보험 공제 없이 계산한 금액이에요."}
            </li>
          </ul>
        </section>
      )}

      {payslipOpen && <PayslipDialog onClose={() => setPayslipOpen(false)} />}
    </main>
  );
}
