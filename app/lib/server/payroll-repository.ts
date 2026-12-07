import "server-only";
import { shiftDate, workedMinutes } from "../attendance";
import { monthlyBase, type PayDay } from "../payroll";
import { buildPayslipDraft, type PayItem, type Payslip, type PayslipDraft, type PayslipInput, type PayrollRow } from "../payslip";
import type { Staff, TaxType } from "../staff";
import { getAttendance } from "./attendance-repository";
import { getStaff } from "./staff-repository";
import { getSupabase, hasSupabase } from "./supabase";

export class PayrollError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}
const SETUP = "급여명세서는 Supabase에 최신 schema.sql을 적용한 뒤 사용할 수 있어요.";
function db() {
  if (!hasSupabase()) throw new PayrollError("급여명세서는 Supabase 연결 후 사용할 수 있어요.", 503);
  return getSupabase();
}

type PayslipRow = {
  id: string; staff_id: string; pay_month: string; pay_date: string; staff_name: string; basis: "hourly" | "monthly"; tax_type: TaxType;
  hourly_wage: number; monthly_salary: number; work_days: number; work_minutes: number; earnings: PayItem[]; deductions: PayItem[];
  gross: number; total_deduction: number; net: number; note: string; revision: number; updated_at: string;
};
const fromRow = (row: PayslipRow): Payslip => ({
  id: row.id, staffId: row.staff_id, month: row.pay_month, payDate: row.pay_date, staffName: row.staff_name, basis: row.basis, taxType: row.tax_type,
  hourlyWage: row.hourly_wage, monthlySalary: row.monthly_salary, workDays: row.work_days, workMinutes: row.work_minutes,
  earnings: row.earnings ?? [], deductions: row.deductions ?? [], gross: Number(row.gross), totalDeduction: Number(row.total_deduction), net: Number(row.net),
  note: row.note, revision: row.revision, updatedAt: row.updated_at,
});

const monthEnd = (month: string) => {
  const [year, index] = month.split("-").map(Number);
  return `${month}-${String(new Date(Date.UTC(year, index, 0)).getUTCDate()).padStart(2, "0")}`;
};
/** 그 달에 한 번이라도 재직했는지(입사일·퇴사일 기준) */
const employedIn = (person: Staff, month: string) => (!person.hireDate || person.hireDate <= monthEnd(month)) && (!person.leaveDate || person.leaveDate >= `${month}-01`);

/** 직원별 근태 기록(그 달 + 첫 주 주휴 계산용 앞 6일). 관리자 근태 관리와 같이 저장된 기록만 씁니다. */
async function payDaysByName(month: string) {
  const days = await getAttendance(shiftDate(`${month}-01`, -6), monthEnd(month));
  const byName = new Map<string, PayDay[]>();
  for (const day of days) {
    for (const entry of day.entries) {
      if (!entry.name) continue;
      const list = byName.get(entry.name) ?? [];
      list.push({ date: day.date, minutes: workedMinutes(entry), absent: entry.status === "absent" });
      byName.set(entry.name, list);
    }
  }
  return byName;
}

async function savedFor(month: string) {
  const { data, error } = await db().from("payslips").select("*").eq("pay_month", month);
  if (error) throw new PayrollError(SETUP, 503);
  return new Map((data as PayslipRow[]).map((row) => [row.staff_id, fromRow(row)]));
}

/** 관리자 급여 탭: 그 달 급여를 받을 직원 목록(근태 계산 초안 + 저장된 명세서) */
export async function payrollMonth(month: string): Promise<PayrollRow[]> {
  const [staff, days, saved] = await Promise.all([getStaff(), payDaysByName(month), savedFor(month)]);
  const rows: PayrollRow[] = [];
  for (const person of staff) {
    const personDays = days.get(person.name) ?? [];
    const worked = personDays.some((day) => day.date.startsWith(month) && day.minutes > 0);
    // 매니저는 재직한 달이면, 크루는 그 달 근무 기록이 있으면 포함. 이미 저장한 명세서가 있으면 항상 포함.
    const include = saved.has(person.id) || (person.role === "manager" ? employedIn(person, month) && monthlyBase(person, month).employed > 0 : worked);
    if (!include) continue;
    rows.push({ staffId: person.id, name: person.name, role: person.role, active: person.active, draft: buildPayslipDraft(person, personDays, month), saved: saved.get(person.id) ?? null });
  }
  return rows.sort((a, b) => Number(a.role !== "manager") - Number(b.role !== "manager") || a.name.localeCompare(b.name, "ko"));
}

async function draftFor(staffId: string, month: string): Promise<{ person: Staff; draft: PayslipDraft }> {
  const person = (await getStaff()).find((item) => item.id === staffId);
  if (!person) throw new PayrollError("직원을 찾지 못했어요.", 404);
  const days = (await payDaysByName(month)).get(person.name) ?? [];
  return { person, draft: buildPayslipDraft(person, days, month) };
}

async function write(input: Omit<PayslipInput, "staffId"> & { staffId: string }, draft: PayslipDraft, actorId: string) {
  const { data, error } = await db().rpc("save_payslip", {
    p_staff_id: input.staffId, p_month: input.month, p_pay_date: input.payDate, p_basis: draft.basis, p_tax_type: draft.taxType,
    p_hourly_wage: draft.hourlyWage, p_monthly_salary: draft.monthlySalary, p_work_days: draft.workDays, p_work_minutes: draft.workMinutes,
    p_earnings: input.earnings, p_deductions: input.deductions, p_note: input.note, p_expected_revision: input.expectedRevision, p_actor: actorId,
  });
  if (error?.code === "40001" || error?.code === "23505") throw new PayrollError("다른 창에서 이 명세서가 바뀌었어요. 새로고침한 뒤 다시 확인해 주세요.", 409);
  if (error?.code === "42501") throw new PayrollError("급여명세서는 대표 계정만 저장할 수 있어요.", 403);
  if (error) throw new PayrollError(error.code === "PGRST202" || error.code === "42P01" ? SETUP : "명세서를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.", 503);
  return data as string;
}

/** 명세서 한 장 저장(지급 완료). 근무일수·시간·시급 같은 기준 정보는 서버가 근태로 다시 계산해 넣습니다. */
export async function savePayslip(input: PayslipInput, actorId: string) {
  const { draft } = await draftFor(input.staffId, input.month);
  await write(input, draft, actorId);
}

/** 아직 명세서가 없는 직원들을 계산값 그대로 한 번에 저장 */
export async function savePayslipDrafts(month: string, payDate: string, staffIds: string[], actorId: string) {
  const rows = await payrollMonth(month);
  let saved = 0;
  for (const row of rows) {
    if (row.saved || !staffIds.includes(row.staffId)) continue;
    const earnings = row.draft.earnings.filter((item) => item.amount > 0);
    if (!earnings.length) continue; // 지급할 금액이 없는 사람은 건너뜀
    await write({ staffId: row.staffId, month, payDate, earnings, deductions: row.draft.deductions, note: "", expectedRevision: 0 }, row.draft, actorId);
    saved += 1;
  }
  return saved;
}

export async function deletePayslip(id: string, expectedRevision: number, actorId: string) {
  const { error } = await db().rpc("delete_payslip", { p_id: id, p_expected_revision: expectedRevision, p_actor: actorId });
  if (error?.code === "40001") throw new PayrollError("이미 바뀌었거나 취소된 명세서예요. 새로고침해 주세요.", 409);
  if (error?.code === "42501") throw new PayrollError("급여명세서는 대표 계정만 취소할 수 있어요.", 403);
  if (error) throw new PayrollError("지급을 취소하지 못했어요.", 503);
}

/** 한 직원의 명세서 전체(최근 달부터) — 직원 스케줄 페이지·직원 상세 */
export async function payslipsOf(staffId: string): Promise<Payslip[]> {
  if (!hasSupabase()) return [];
  const { data, error } = await getSupabase().from("payslips").select("*").eq("staff_id", staffId).order("pay_month", { ascending: false });
  if (error) throw new PayrollError(SETUP, 503);
  return (data as PayslipRow[]).map(fromRow);
}
