// 급여명세서: 관리자 "급여" 탭에서 실제 지급한 금액을 저장하고, 직원 스케줄 페이지에서 봅니다.
import { formatMinutes } from "./attendance";
import { calculatePay, type PayDay } from "./payroll";
import { STORE_INFO } from "./site-info";
import { type Staff, type StaffRole, type TaxType, taxTypes, won } from "./staff";

export type PayItem = { label: string; amount: number; detail?: string };
export type Payslip = {
  id: string;
  staffId: string;
  month: string;
  payDate: string;
  staffName: string;
  basis: "hourly" | "monthly";
  taxType: TaxType;
  hourlyWage: number;
  monthlySalary: number;
  workDays: number;
  workMinutes: number;
  earnings: PayItem[];
  deductions: PayItem[];
  gross: number;
  totalDeduction: number;
  net: number;
  note: string;
  revision: number;
  updatedAt: string;
};
/** 근태 기록으로 계산한 "이렇게 지급하면 됩니다" 초안 */
export type PayslipDraft = Pick<Payslip, "basis" | "taxType" | "hourlyWage" | "monthlySalary" | "workDays" | "workMinutes" | "earnings" | "deductions">;
export type PayrollRow = { staffId: string; name: string; role: StaffRole; active: boolean; draft: PayslipDraft; saved: Payslip | null };

export const MAX_PAY_ITEMS = 20;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const isMonth = (value: string) => MONTH.test(value);
export const monthLabel = (month: string) => `${month.slice(0, 4)}년 ${Number(month.slice(5, 7))}월`;
export const sumItems = (items: PayItem[]) => items.reduce((total, item) => total + item.amount, 0);

/** 그 달 근무분의 기본 지급일: 다음 달 급여일(store-info.json contract.payDay). 토·일이면 앞당긴 금요일. */
export function defaultPayDate(month: string) {
  const [year, index] = month.split("-").map(Number);
  const last = new Date(Date.UTC(year, index + 1, 0)).getUTCDate();
  const date = new Date(Date.UTC(year, index, Math.min(STORE_INFO.contract.payDay, last)));
  const weekday = date.getUTCDay();
  if (weekday === 6) date.setUTCDate(date.getUTCDate() - 1);
  if (weekday === 0) date.setUTCDate(date.getUTCDate() - 2);
  return date.toISOString().slice(0, 10);
}

/** 이전 달 (기본으로 보여 줄 "지난달 근무분") */
export function previousMonth(today: string) {
  const date = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 2, 1));
  return date.toISOString().slice(0, 7);
}

/**
 * 근태 기록(days: 그 달 + 앞 6일) → 명세서 초안. 관리자 근태 관리의 급여 계산과 같습니다.
 * 크루: 기본급(근무시간 × 시급) + 주휴수당. 매니저: 월급(주휴수당 포함으로 보아 따로 적지 않음).
 */
export function buildPayslipDraft(person: Staff, days: PayDay[], month: string): PayslipDraft {
  const pay = calculatePay(days, month, person);
  const monthDays = days.filter((day) => day.date.startsWith(month));
  const workMinutes = monthDays.reduce((sum, day) => sum + day.minutes, 0);
  const workDays = monthDays.filter((day) => day.minutes > 0).length;
  const earnings: PayItem[] =
    pay.basis === "monthly"
      ? [{ label: "기본급(월급)", amount: pay.basePay, detail: pay.proratedDays ? `월급 ${won(person.monthlySalary)} × ${pay.proratedDays.employed}/${pay.proratedDays.total}일` : `월급 ${won(person.monthlySalary)}` }]
      : [
          { label: "기본급", amount: pay.basePay, detail: `${formatMinutes(workMinutes)} × 시급 ${won(person.hourlyWage)}` },
          ...(pay.weeklyHolidayPay > 0 ? [{ label: "주휴수당", amount: pay.weeklyHolidayPay, detail: `${pay.weeklyHolidayWeeks}주` }] : []),
        ];
  return {
    basis: pay.basis,
    taxType: person.taxType,
    hourlyWage: pay.basis === "hourly" ? person.hourlyWage : 0,
    monthlySalary: pay.basis === "monthly" ? person.monthlySalary : 0,
    workDays,
    workMinutes,
    earnings,
    deductions: pay.deductions.map((item) => ({ label: item.label, amount: item.amount })),
  };
}

/** 저장 요청 검사 (금액은 0 이상 정수, 항목 이름 1~30자) */
export function validatePayslipInput(input: unknown) {
  const value = (input ?? {}) as Record<string, unknown>;
  const text = (key: string) => (typeof value[key] === "string" ? (value[key] as string) : "");
  const staffId = text("staffId");
  const month = text("month");
  const payDate = text("payDate");
  if (!/^[0-9a-f-]{36}$/i.test(staffId)) throw new Error("직원을 확인해 주세요.");
  if (!isMonth(month)) throw new Error("급여 월을 확인해 주세요.");
  if (!DATE.test(payDate) || Number.isNaN(Date.parse(payDate))) throw new Error("지급일을 확인해 주세요.");
  const items = (key: "earnings" | "deductions", label: string): PayItem[] => {
    const list = value[key];
    if (!Array.isArray(list) || list.length > MAX_PAY_ITEMS) throw new Error(`${label} 항목을 확인해 주세요.`);
    return list.map((raw) => {
      const item = (raw ?? {}) as Record<string, unknown>;
      const name = typeof item.label === "string" ? item.label.trim() : "";
      const amount = Number(item.amount);
      const detail = typeof item.detail === "string" ? item.detail.trim().slice(0, 80) : "";
      if (!name || name.length > 30) throw new Error(`${label} 항목 이름을 입력해 주세요. (30자 이내)`);
      if (!Number.isSafeInteger(amount) || amount < 0 || amount > 100_000_000) throw new Error(`"${name}" 금액을 확인해 주세요.`);
      return detail ? { label: name, amount, detail } : { label: name, amount };
    });
  };
  const earnings = items("earnings", "지급");
  const deductions = items("deductions", "공제");
  if (!earnings.length) throw new Error("지급 항목을 하나 이상 입력해 주세요.");
  const note = text("note").trim();
  if (note.length > 300) throw new Error("메모는 300자 이내로 입력해 주세요.");
  const expectedRevision = Number(value.expectedRevision ?? 0);
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) throw new Error("저장 버전을 확인해 주세요.");
  return { staffId, month, payDate, earnings, deductions, note, expectedRevision };
}
export type PayslipInput = ReturnType<typeof validatePayslipInput>;

export const payslipTaxLabel = (taxType: TaxType) => taxTypes[taxType];
