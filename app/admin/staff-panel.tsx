"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FileCheck2, FileX2, Plus, Save, Search, Users } from "lucide-react";
import { crewBadge, crewDayTypes, type CrewDayType, crewShiftTypes, type CrewShiftType, emptyStaff, formatPhone, maskAccount, MINIMUM_MONTHLY, MINIMUM_WAGE, payFor, scheduleTimesLabel, shiftOn, hasDayShifts, weeklyMinutes, type DayShift, staffRoles, type StaffRole, type Staff, taxTypes, type TaxType, weekdayLabels, weekdayOrder, won, workDaysLabel } from "../lib/staff";
import { formatMinutes, workedMinutes } from "../lib/attendance";
import { EmptyState, Field } from "./admin-ui";
import ContractBox from "./contract-box";
import PayslipHistory from "./payslip-history";

type Filter = "active" | "inactive" | "all";
/** 근무 구분 필터: 매니저 / 크루 평일 / 크루 주말 */
const GROUPS = [
  ["any", "전체", () => true],
  ["manager", "매니저", (item: Staff) => item.role === "manager"],
  ["weekday", "평일", (item: Staff) => item.role === "crew" && item.crewDays === "weekday"],
  ["weekend", "주말", (item: Staff) => item.role === "crew" && item.crewDays === "weekend"],
] as const;
type Group = (typeof GROUPS)[number][0];

export default function StaffPanel() {
  const router = useRouter();
  const [staff, setStaff] = useState<Staff[]>([]);
  const [draft, setDraft] = useState<Staff>(emptyStaff);
  const [filter, setFilter] = useState<Filter>("active");
  const [group, setGroup] = useState<Group>("any");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState("local");
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const original = staff.find((item) => item.id === draft.id);
  const dirty = JSON.stringify(draft) !== JSON.stringify(original ?? emptyStaff());

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/admin/staff", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (response.status === 401) {
          router.replace("/admin/login");
          router.refresh();
          return;
        }
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        setStaff(result.staff);
        setMode(result.mode);
      })
      .catch((error) => {
        if (error.name !== "AbortError") setError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [router]);

  function select(next: Staff) {
    if (next.id === draft.id && next.revision === draft.revision) return;
    if (dirty && !window.confirm("저장하지 않은 직원 정보가 있습니다. 이동하면 입력 내용이 사라집니다. 이동할까요?")) return;
    setDraft({ ...next, workDays: [...next.workDays], dayShifts: { ...next.dayShifts } });
    setError("");
    setFeedback("");
  }
  const set = <K extends keyof Staff>(key: K, value: Staff[K]) => setDraft((current) => ({ ...current, [key]: value }));
  // 요일을 켜고 끌 때, 요일별 시간을 쓰는 중이면 그 요일 시간도 같이 추가·삭제합니다.
  const setDays = (days: number[]) =>
    setDraft((current) => {
      const workDays = [...new Set(days)].sort();
      if (!hasDayShifts(current)) return { ...current, workDays };
      const dayShifts = Object.fromEntries(workDays.map((day) => [String(day), shiftOn(current, day)]));
      return { ...current, workDays, dayShifts };
    });
  const toggleDay = (day: number) => setDays(draft.workDays.includes(day) ? draft.workDays.filter((item) => item !== day) : [...draft.workDays, day]);
  const sameHours = !hasDayShifts(draft);
  // 체크: 모든 요일 공통 시간 / 해제: 지금 공통 시간을 요일마다 복사해서 따로 고칠 수 있게
  const setSameHours = (same: boolean) =>
    setDraft((current) => ({
      ...current,
      dayShifts: same ? {} : Object.fromEntries(current.workDays.map((day) => [String(day), { start: current.start, end: current.end, breakMinutes: current.breakMinutes }])),
    }));
  const setDayShift = (day: number, patch: Partial<DayShift>) =>
    setDraft((current) => ({ ...current, dayShifts: { ...current.dayShifts, [String(day)]: { ...shiftOn(current, day), ...patch } } }));

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    // 이미 등록된 직원의 근무 요일·시간이 바뀌었으면, 이미 저장된 앞으로의 근태 일정도 바꿀지 묻습니다.
    const scheduleOf = (person: Staff) => JSON.stringify([[...person.workDays].sort(), person.start, person.end, person.breakMinutes, person.dayShifts ?? {}]);
    const applyFuture =
      !!original && scheduleOf(original) !== scheduleOf(draft) &&
      window.confirm("근무 요일·시간이 바뀌었어요.\n앞으로 일정(내일부터)을 모두 새 근무 시간으로 수정하시겠습니까?\n\n[확인] 앞으로 일정 모두 수정\n[취소] 직원 정보만 저장 (이미 잡힌 일정은 그대로)");
    setSaving(true);
    setError("");
    setFeedback("");
    try {
      const response = await fetch("/api/admin/staff", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...draft, expectedRevision: draft.revision, applyFuture }),
      });
      if (response.status === 401) {
        router.replace("/admin/login");
        router.refresh();
        return;
      }
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setStaff(result.staff);
      setMode(result.mode);
      const saved = (result.staff as Staff[]).find((item) => item.id === result.id);
      if (saved) setDraft({ ...saved, workDays: [...saved.workDays] });
      if (result.scheduleError) setError(result.scheduleError);
      const schedule = result.schedule as { changed: number; skipped: number } | null;
      setFeedback(
        `${draft.name}님 정보를 저장했습니다.` +
          (schedule ? ` 앞으로 일정도 새 근무 시간으로 수정했어요${schedule.changed ? ` (저장된 일정 ${schedule.changed}일 변경)` : ""}.` : "") +
          (schedule?.skipped ? ` ${schedule.skipped}일은 다른 창에서 바뀌어 건너뛰었어요. 근태 관리에서 확인해 주세요.` : ""),
      );
    } catch (error) {
      setError(error instanceof Error ? error.message : "저장하지 못했습니다.");
    } finally {
      setSaving(false);
    }
  }

  const keyword = query.trim();
  const byStatus = staff.filter((item) => filter === "all" || (filter === "active") === item.active);
  const inGroup = GROUPS.find(([key]) => key === group)![2];
  const visible = byStatus.filter(
    (item) => inGroup(item) && (!keyword || item.name.includes(keyword) || item.phone.replace(/-/g, "").includes(keyword.replace(/-/g, ""))),
  );
  const activeCount = staff.filter((item) => item.active).length;
  const dailyMinutes = workedMinutes({ status: "work", start: draft.start, end: draft.end, breakMinutes: draft.breakMinutes });
  const weekMinutes = weeklyMinutes(draft);

  return (
    <div className="staff-workspace">
      <div className="admin-tip">
        <Users size={17} />
        <span>
          {mode === "supabase" ? "Supabase에 직원 정보가 저장됩니다." : "현재 직원 정보는 개발 서버의 .local-data 파일에 저장됩니다."} 연락처·계좌번호는 관리자만 볼 수 있습니다. 근무
          요일·시간은 근태 관리에서 그날 근무자로 자동으로 불러옵니다.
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
      <div className="staff-layout">
        <section className="admin-card staff-list">
          <div className="admin-card-heading">
            <h2>
              직원 목록 <span>재직 {activeCount}명</span>
            </h2>
            <button type="button" className="admin-primary" onClick={() => select(emptyStaff())}>
              <Plus size={15} /> 새 직원
            </button>
          </div>
          <div className="staff-filters">
            <label className="staff-search">
              <Search size={15} />
              <input aria-label="이름 또는 연락처 검색" placeholder="이름 · 연락처 검색" value={query} onChange={(event) => setQuery(event.target.value)} />
            </label>
            <div className="sales-group-tabs">
              {(
                [
                  ["active", "재직"],
                  ["inactive", "퇴사"],
                  ["all", "전체"],
                ] as const
              ).map(([key, label]) => (
                <button type="button" key={key} className={filter === key ? "active" : ""} aria-pressed={filter === key} onClick={() => setFilter(key)}>
                  {label}
                </button>
              ))}
            </div>
            <div className="staff-group-chips" role="group" aria-label="근무 구분">
              {GROUPS.map(([key, label, match]) => (
                <button type="button" key={key} className={group === key ? "active" : ""} aria-pressed={group === key} onClick={() => setGroup(key)}>
                  {label}
                  <small>{byStatus.filter(match).length}</small>
                </button>
              ))}
            </div>
          </div>
          {loading ? (
            <EmptyState>직원 정보를 불러오고 있어요…</EmptyState>
          ) : !visible.length ? (
            <EmptyState>{staff.length ? "조건에 맞는 직원이 없습니다." : "등록된 직원이 없습니다. 오른쪽 위 '새 직원'으로 등록해 주세요."}</EmptyState>
          ) : (
            <ul className="staff-rows">
              {visible.map((item) => (
                <li key={item.id}>
                  <button type="button" className={`staff-row ${draft.id === item.id ? "active" : ""} ${item.active ? "" : "is-inactive"}`} onClick={() => select(item)}>
                    <span className="staff-row-main">
                      <strong>
                        {item.name}
                        <span className={`staff-role ${item.role}`}>{item.role === "manager" ? "매니저" : "크루"}</span>
                        {crewBadge(item) && <span className="staff-crew-badge">{crewBadge(item)}</span>}
                        {!item.active && <em>퇴사</em>}
                      </strong>
                      <small>
                        {item.phone || "연락처 없음"} · {item.role === "manager" ? `월급 ${won(item.monthlySalary)}` : `시급 ${won(item.hourlyWage)}`}
                      </small>
                    </span>
                    <span className="staff-row-schedule">
                      <strong>{workDaysLabel(item.workDays)}</strong>
                      <small>{scheduleTimesLabel(item)}</small>
                    </span>
                    <span className="staff-row-meta">
                      <span className={`staff-tax ${item.taxType}`}>{taxTypes[item.taxType]}</span>
                      <span className={`staff-contract ${item.contract ? "done" : ""}`} title={item.contract ? "근로계약서 작성" : "근로계약서 미작성"}>
                        {item.contract ? <FileCheck2 size={14} /> : <FileX2 size={14} />}
                        계약서
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="admin-card staff-form">
          <div className="admin-card-heading">
            <h2>{draft.id ? `${original?.name ?? draft.name} 정보` : "새 직원 등록"}</h2>
            {dirty && <span className="admin-pill">저장 안 됨</span>}
          </div>
          <form onSubmit={save}>
            <fieldset className="admin-workspace" disabled={saving || loading}>
              <span className="admin-field-label">직원 유형</span>
              <div className="staff-role-choices" role="radiogroup" aria-label="직원 유형">
                {(Object.entries(staffRoles) as [StaffRole, string][]).map(([key, label]) => (
                  <button
                    type="button"
                    role="radio"
                    key={key}
                    aria-checked={draft.role === key}
                    className={draft.role === key ? "active" : ""}
                    onClick={() => {
                      set("role", key);
                      if (key === "manager" && !draft.monthlySalary) set("monthlySalary", MINIMUM_MONTHLY);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {draft.role === "crew" && (
                <div className="staff-crew-types">
                  <div>
                    <span className="admin-field-label">근무 구분</span>
                    <div className="staff-crew-choices" role="radiogroup" aria-label="근무 구분">
                      {(Object.entries(crewDayTypes) as [CrewDayType, string][]).map(([key, label]) => (
                        <button type="button" role="radio" key={key} aria-checked={draft.crewDays === key} className={draft.crewDays === key ? "active" : ""} onClick={() => set("crewDays", draft.crewDays === key ? "" : key)}>
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <span className="admin-field-label">타임</span>
                    <div className="staff-crew-choices" role="radiogroup" aria-label="타임">
                      {(Object.entries(crewShiftTypes) as [CrewShiftType, string][]).map(([key, label]) => (
                        <button type="button" role="radio" key={key} aria-checked={draft.crewShift === key} className={draft.crewShift === key ? "active" : ""} onClick={() => set("crewShift", draft.crewShift === key ? "" : key)}>
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              <div className="admin-form-grid">
                <Field label="이름 *">
                  <input required maxLength={30} value={draft.name} onChange={(event) => set("name", event.target.value)} autoComplete="off" />
                </Field>
                <Field label="연락처">
                  <input type="tel" inputMode="numeric" value={draft.phone} onChange={(event) => set("phone", formatPhone(event.target.value))} autoComplete="off" />
                </Field>
                <Field label="생년월일 (6자리)">
                  <input
                    inputMode="numeric"
                    maxLength={6}
                    pattern="[0-9]{6}"
                    value={draft.birthDate}
                    onChange={(event) => set("birthDate", event.target.value.replace(/\D/g, "").slice(0, 6))}
                    autoComplete="off"
                  />
                </Field>
                <Field label="일정 페이지 로그인">
                  <span className="admin-hint staff-login-hint">{draft.birthDate.length === 6 ? "생년월일로 /schedule에서 본인 일정 확인 가능" : "생년월일을 넣어야 /schedule 로그인 가능"}</span>
                </Field>
                <Field label="입사일">
                  <input type="date" value={draft.hireDate} max={draft.leaveDate || undefined} onChange={(event) => set("hireDate", event.target.value)} />
                </Field>
                <Field label="퇴사일">
                  <input
                    type="date"
                    value={draft.leaveDate}
                    min={draft.hireDate || undefined}
                    onChange={(event) => {
                      set("leaveDate", event.target.value);
                      if (event.target.value) set("active", false);
                    }}
                  />
                </Field>
                <Field label="주소">
                  <input maxLength={200} value={draft.address} onChange={(event) => set("address", event.target.value)} autoComplete="off" />
                </Field>
              </div>

              <div className="staff-section">
                <span className="staff-section-title">고정 근무</span>
                <div className="staff-days" role="group" aria-label="근무 요일">
                  {weekdayOrder.map((day) => (
                    <button
                      type="button"
                      key={day}
                      className={`${draft.workDays.includes(day) ? "active" : ""} ${day === 0 ? "sun" : day === 6 ? "sat" : ""}`}
                      aria-pressed={draft.workDays.includes(day)}
                      onClick={() => toggleDay(day)}
                    >
                      {weekdayLabels[day]}
                    </button>
                  ))}
                  <button type="button" className="staff-days-preset" onClick={() => setDays([1, 2, 3, 4, 5])}>
                    평일
                  </button>
                  <button type="button" className="staff-days-preset" onClick={() => setDays([0, 6])}>
                    주말
                  </button>
                </div>
                <label className="admin-checkbox staff-same-hours">
                  <input type="checkbox" checked={sameHours} disabled={!draft.workDays.length && sameHours} onChange={(event) => setSameHours(event.target.checked)} />
                  모든 요일 같은 시간
                </label>
                {!sameHours && (
                  <div className="staff-day-shifts" role="group" aria-label="요일별 근무 시간">
                    {weekdayOrder
                      .filter((day) => draft.workDays.includes(day))
                      .map((day) => {
                        const shift = shiftOn(draft, day);
                        return (
                          <div className="staff-day-shift" key={day}>
                            <span className={day === 0 ? "sun" : day === 6 ? "sat" : ""}>{weekdayLabels[day]}</span>
                            <input aria-label={`${weekdayLabels[day]}요일 출근`} required type="time" step={60} value={shift.start} onChange={(event) => setDayShift(day, { start: event.target.value })} />
                            <i aria-hidden="true">~</i>
                            <input aria-label={`${weekdayLabels[day]}요일 퇴근`} required type="time" step={60} value={shift.end} onChange={(event) => setDayShift(day, { end: event.target.value })} />
                            <label>
                              휴게
                              <input aria-label={`${weekdayLabels[day]}요일 휴게(분)`} required type="number" min={0} max={600} step={1} value={shift.breakMinutes} onChange={(event) => setDayShift(day, { breakMinutes: Math.max(0, Number(event.target.value) || 0) })} />
                              분
                            </label>
                          </div>
                        );
                      })}
                  </div>
                )}
                {sameHours && (
                <div className="staff-time-grid">
                  <Field label="출근">
                    <input required type="time" step={60} value={draft.start} onChange={(event) => set("start", event.target.value)} />
                  </Field>
                  <Field label="퇴근">
                    <input required type="time" step={60} value={draft.end} onChange={(event) => set("end", event.target.value)} />
                  </Field>
                  <Field label="휴게(분)">
                    <input required type="number" min={0} max={600} step={1} value={draft.breakMinutes} onChange={(event) => set("breakMinutes", Math.max(0, Number(event.target.value) || 0))} />
                  </Field>
                </div>
                )}
                <p className="admin-hint">
                  {sameHours ? `하루 ${formatMinutes(dailyMinutes)} · ` : ""}주 {draft.workDays.length}일 = 주 {formatMinutes(weekMinutes)}
                </p>
              </div>

              <div className="staff-section">
                <span className="staff-section-title">급여 · 신고</span>
                {draft.role === "manager" ? (
                  <>
                    <div className="staff-wage">
                      <Field label="월급 (원, 세전)">
                        <input
                          required
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={100000000}
                          step={1}
                          value={draft.monthlySalary}
                          onChange={(event) => set("monthlySalary", Math.max(0, Math.round(Number(event.target.value) || 0)))}
                        />
                      </Field>
                      <button type="button" className="admin-secondary" onClick={() => set("monthlySalary", MINIMUM_MONTHLY)} disabled={draft.monthlySalary === MINIMUM_MONTHLY}>
                        최저월급 {won(MINIMUM_MONTHLY)}
                      </button>
                    </div>
                    <p className="admin-hint">
                      주휴수당은 월급에 포함된 것으로 계산합니다. 월 중간 입사·퇴사는 재직 일수만큼 일할 계산합니다. (최저월급 = 최저시급 × 209시간)
                      {draft.monthlySalary > 0 && draft.monthlySalary < MINIMUM_MONTHLY && <strong className="staff-wage-warning"> · 최저월급보다 낮습니다</strong>}
                    </p>
                  </>
                ) : (
                  <>
                    <div className="staff-wage">
                      <Field label="시급 (원)">
                        <input
                          required
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={1000000}
                          step={1}
                          value={draft.hourlyWage}
                          onChange={(event) => set("hourlyWage", Math.max(0, Math.round(Number(event.target.value) || 0)))}
                        />
                      </Field>
                      <button type="button" className="admin-secondary" onClick={() => set("hourlyWage", MINIMUM_WAGE)} disabled={draft.hourlyWage === MINIMUM_WAGE}>
                        최저시급 {won(MINIMUM_WAGE)}
                      </button>
                    </div>
                    <p className="admin-hint">
                      고정 근무 기준 예상 월급 약 {won(payFor(weekMinutes * 4.345, draft.hourlyWage))} (주 {draft.workDays.length}일 × 4.345주, 주휴·연장수당 제외)
                      {draft.hourlyWage < MINIMUM_WAGE && <strong className="staff-wage-warning"> · 최저시급보다 낮습니다</strong>}
                    </p>
                  </>
                )}
                <div className="staff-account-grid">
                  <Field label="은행">
                    <input maxLength={20} value={draft.bank} onChange={(event) => set("bank", event.target.value)} list="staff-banks" autoComplete="off" />
                  </Field>
                  <Field label="계좌번호">
                    <input
                      inputMode="numeric"
                      maxLength={30}
                      value={draft.accountNumber}
                      onChange={(event) => set("accountNumber", event.target.value.replace(/[^0-9-]/g, ""))}
                      autoComplete="off"
                    />
                  </Field>
                  <Field label="예금주">
                    <input maxLength={30} value={draft.accountHolder} onChange={(event) => set("accountHolder", event.target.value)} autoComplete="off" />
                  </Field>
                </div>
                <datalist id="staff-banks">
                  {["국민", "신한", "우리", "하나", "농협", "기업", "카카오뱅크", "토스뱅크", "케이뱅크", "새마을금고", "우체국", "수협", "SC제일"].map((bank) => (
                    <option key={bank} value={bank} />
                  ))}
                </datalist>
                <span className="admin-field-label">신고 유형</span>
                <div className="staff-tax-choices" role="radiogroup" aria-label="신고 유형">
                  {(Object.entries(taxTypes) as [TaxType, string][]).map(([key, label]) => (
                    <button type="button" role="radio" key={key} aria-checked={draft.taxType === key} className={draft.taxType === key ? "active" : ""} onClick={() => set("taxType", key)}>
                      {label}
                    </button>
                  ))}
                </div>
                <label className="staff-toggle">
                  <input type="checkbox" checked={draft.contract} onChange={(event) => set("contract", event.target.checked)} />
                  <span>근로계약서 작성 완료</span>
                </label>
              </div>
              {draft.id && <ContractBox key={draft.id} staffId={draft.id} staffName={draft.name} dirty={dirty} />}
              {draft.id && <PayslipHistory key={`pay-${draft.id}`} staffId={draft.id} />}

              <div className="admin-form-grid">
                <Field label="메모">
                  <textarea rows={3} maxLength={500} value={draft.memo} onChange={(event) => set("memo", event.target.value)} />
                </Field>
                <Field label="특이사항">
                  <textarea rows={3} maxLength={500} value={draft.special} onChange={(event) => set("special", event.target.value)} />
                </Field>
              </div>

              <label className="staff-toggle">
                <input type="checkbox" checked={!draft.active} onChange={(event) => set("active", !event.target.checked)} />
                <span>퇴사 처리 (근태 자동 불러오기에서 제외, 기존 기록은 유지 · 퇴사일을 넣으면 자동 체크)</span>
              </label>

              <div className="staff-form-actions">
                {draft.id && original && <span className="admin-hint">계좌 {original.accountNumber ? `${original.bank} ${maskAccount(original.accountNumber)}` : "미등록"}</span>}
                <button className="admin-primary" type="submit" disabled={!dirty}>
                  <Save size={16} />
                  {saving ? "저장 중…" : draft.id ? "변경 저장" : "직원 등록"}
                </button>
              </div>
            </fieldset>
          </form>
        </section>
      </div>
    </div>
  );
}
