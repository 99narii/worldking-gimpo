import type { Staff, TaxType } from "./staff";

export type PayProfile = Pick<Staff, "role" | "hourlyWage" | "monthlySalary" | "taxType" | "hireDate" | "leaveDate">;

/**
 * 급여 추정 기준 (2026년). 매년 고시 요율로 바꿔 주세요.
 * 근로자 부담분만 반영합니다. 근로소득세(간이세액표)는 계산하지 않습니다.
 */
export const PAYROLL_RATES = {
  year: 2026,
  nationalPension: 0.0475, // 국민연금 9.5%의 절반
  healthInsurance: 0.03595, // 건강보험 7.19%의 절반
  longTermCareOfHealth: 0.1314, // 장기요양보험료 = 건강보험료 × 13.14%
  employmentInsurance: 0.009, // 고용보험 근로자 0.9%
  businessIncomeTax: 0.03, // 사업소득 원천징수 3%
  businessLocalTax: 0.003, // 지방소득세 0.3%
  dailyDeduction: 150_000, // 일용근로소득 1일 근로소득공제
  dailyTaxPercent: 6, // 일용근로소득 세율 6%
  dailyTaxCreditPercent: 55, // 근로소득세액공제 55% (실효 2.7%)
  dailyMinimumTax: 1_000, // 소액부징수: 1일 소득세 1,000원 미만은 징수 안 함
} as const;

export type PayDay = { date: string; minutes: number; absent: boolean };
export type Deduction = { label: string; amount: number };
export type PayBreakdown = {
  /** monthly = 매니저 월급, hourly = 크루 시급 × 근무시간 */
  basis: "monthly" | "hourly";
  /** 월급제에서 월 중 입사·퇴사로 일할 계산한 경우의 재직 일수 / 그 달 일수 */
  proratedDays: { employed: number; total: number } | null;
  basePay: number;
  weeklyHolidayPay: number;
  weeklyHolidayWeeks: number;
  gross: number;
  deductions: Deduction[];
  totalDeduction: number;
  net: number;
};

const floor10 = (value: number) => Math.floor(value / 10) * 10;
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
const addDays = (date: string, days: number) => {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
};

/**
 * 주휴수당: 월~일 한 주의 근무가 15시간 이상이고 결근이 없으면 min(주 근무시간, 40) / 40 × 8시간분.
 * 그 주의 일요일이 속한 달에 포함합니다. `days` 에는 달 첫 주의 앞선 날짜(최대 6일)도 넣어야 정확합니다.
 */
export function weeklyHoliday(days: PayDay[], month: string, hourlyWage: number) {
  const byDate = new Map(days.map((day) => [day.date, day]));
  let pay = 0;
  let weeks = 0;
  // Walk every calendar Sunday of the month (not only dates present in `days`: a person may never work Sundays).
  for (let sunday = addDays(`${month}-01`, (7 - weekday(`${month}-01`)) % 7); sunday.startsWith(month); sunday = addDays(sunday, 7)) {
    const week = Array.from({ length: 7 }, (_, index) => byDate.get(addDays(sunday, index - 6)));
    const minutes = week.reduce((sum, item) => sum + (item?.minutes ?? 0), 0);
    if (minutes < 15 * 60 || week.some((item) => item?.absent)) continue;
    pay += Math.round((Math.min(minutes, 40 * 60) / (40 * 60)) * 8 * hourlyWage);
    weeks += 1;
  }
  return { pay, weeks };
}

export function deductionsFor(taxType: TaxType, gross: number, days: PayDay[], hourlyWage: number): Deduction[] {
  const rates = PAYROLL_RATES;
  if (taxType === "business") {
    return [
      { label: "소득세 3%", amount: floor10(gross * rates.businessIncomeTax) },
      { label: "지방소득세 0.3%", amount: floor10(gross * rates.businessLocalTax) },
    ];
  }
  if (taxType === "insurance") {
    const health = floor10(gross * rates.healthInsurance);
    return [
      { label: "국민연금 4.75%", amount: floor10(gross * rates.nationalPension) },
      { label: "건강보험 3.595%", amount: health },
      { label: "장기요양보험", amount: floor10(health * rates.longTermCareOfHealth) },
      { label: "고용보험 0.9%", amount: floor10(gross * rates.employmentInsurance) },
    ];
  }
  if (taxType === "daily") {
    let incomeTax = 0;
    for (const day of days) {
      const taxable = Math.max(0, Math.floor((day.minutes * hourlyWage) / 60) - rates.dailyDeduction);
      const computed = Math.floor((taxable * rates.dailyTaxPercent) / 100);
      const tax = computed - Math.floor((computed * rates.dailyTaxCreditPercent) / 100);
      if (tax >= rates.dailyMinimumTax) incomeTax += tax;
    }
    return [
      { label: "고용보험 0.9%", amount: floor10(gross * rates.employmentInsurance) },
      { label: "일용근로소득세", amount: incomeTax },
      { label: "지방소득세", amount: Math.floor(incomeTax * 0.1) },
    ];
  }
  return [];
}

/** 월급제: 그 달에 재직한 날짜 비율로 일할 계산합니다(입사일·퇴사일 기준). 주휴수당은 월급에 포함된 것으로 봅니다. */
export function monthlyBase(person: Pick<PayProfile, "monthlySalary" | "hireDate" | "leaveDate">, month: string) {
  const [year, index] = month.split("-").map(Number);
  const total = new Date(Date.UTC(year, index, 0)).getUTCDate();
  let employed = 0;
  for (let day = 1; day <= total; day += 1) {
    const date = `${month}-${String(day).padStart(2, "0")}`;
    if ((!person.hireDate || person.hireDate <= date) && (!person.leaveDate || date <= person.leaveDate)) employed += 1;
  }
  return { pay: Math.round((person.monthlySalary * employed) / total), employed, total };
}

/** `days` may include up to 6 days before the month (for the first week's 주휴수당); only the month's days are paid. */
export function calculatePay(days: PayDay[], month: string, person: PayProfile, options: { weeklyHoliday?: boolean } = {}): PayBreakdown {
  const monthDays = days.filter((day) => day.date.startsWith(month));
  let basePay: number;
  let holiday = { pay: 0, weeks: 0 };
  let proratedDays: PayBreakdown["proratedDays"] = null;
  if (person.role === "manager") {
    const salary = monthlyBase(person, month);
    basePay = salary.pay;
    if (salary.employed !== salary.total) proratedDays = { employed: salary.employed, total: salary.total };
  } else {
    const minutes = monthDays.reduce((sum, day) => sum + day.minutes, 0);
    basePay = Math.round((minutes * person.hourlyWage) / 60);
    if (options.weeklyHoliday !== false) holiday = weeklyHoliday(days, month, person.hourlyWage);
  }
  const gross = basePay + holiday.pay;
  const deductions = deductionsFor(person.taxType, gross, monthDays, person.hourlyWage).filter((item) => item.amount > 0);
  const totalDeduction = deductions.reduce((sum, item) => sum + item.amount, 0);
  return {
    basis: person.role === "manager" ? "monthly" : "hourly",
    proratedDays,
    basePay,
    weeklyHolidayPay: holiday.pay,
    weeklyHolidayWeeks: holiday.weeks,
    gross,
    deductions,
    totalDeduction,
    net: gross - totalDeduction,
  };
}
