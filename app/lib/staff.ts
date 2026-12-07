export const staffRoles = { crew: "크루 (시급제)", manager: "매니저 (월급제)" } as const;
export type StaffRole = keyof typeof staffRoles;
export const taxTypes = { insurance: "4대보험", business: "사업소득(3.3%)", daily: "일용직", none: "신고 안 함" } as const;
export type TaxType = keyof typeof taxTypes;
/** 크루 근무 구분과 타임. 목록 배지에 "평/오픈"처럼 줄여서 보여 줍니다. */
export const crewDayTypes = { weekday: "평일", weekend: "주말" } as const;
export type CrewDayType = keyof typeof crewDayTypes;
export const crewShiftTypes = { open: "오픈", middle: "미들", close: "마감", all: "all" } as const;
export type CrewShiftType = keyof typeof crewShiftTypes;
const crewDayShort: Record<CrewDayType, string> = { weekday: "평", weekend: "주" };
/** 2026년 최저시급(원). 매년 고시 금액으로 바꿔 주세요. 새 직원 시급의 기본값입니다. */
export const MINIMUM_WAGE = 10320;
/** 월 최저임금 = 최저시급 × 209시간 (주 40시간 + 주휴 8시간 기준). 매니저 월급의 기본값입니다. */
export const MINIMUM_MONTHLY = MINIMUM_WAGE * 209;
export const weekdayLabels = ["일", "월", "화", "수", "목", "금", "토"] as const;
/** Display order Mon → Sun; values are JS getDay() numbers. */
export const weekdayOrder = [1, 2, 3, 4, 5, 6, 0] as const;

export type Staff = {
  id: string;
  name: string;
  /** crew = 시급제 파트타이머, manager = 월급제 */
  role: StaffRole;
  /** 크루만: 평일/주말 ("" = 미지정) */
  crewDays: CrewDayType | "";
  /** 크루만: 오픈/미들/마감/all ("" = 미지정) */
  crewShift: CrewShiftType | "";
  phone: string;
  /** 생년월일 6자리 YYMMDD (직원 일정 페이지 로그인에 사용) */
  birthDate: string;
  workDays: number[];
  /** 모든 요일 공통 출근·퇴근·휴게 (요일별 시간이 없을 때 사용) */
  start: string;
  end: string;
  breakMinutes: number;
  /** 요일별 근무 시간. 키는 요일 번호("0"=일 … "6"=토). 비어 있으면 모든 요일 start~end. */
  dayShifts: DayShifts;
  hourlyWage: number;
  /** 매니저 월 급여(세전). 크루는 사용하지 않습니다. */
  monthlySalary: number;
  hireDate: string;
  leaveDate: string;
  bank: string;
  accountNumber: string;
  accountHolder: string;
  taxType: TaxType;
  contract: boolean;
  /** 주소 (전자 근로계약서 서명 때 직원이 입력) */
  address: string;
  /** 전자 근로계약서 서명 시각 (없으면 "") */
  contractSignedAt: string;
  memo: string;
  special: string;
  active: boolean;
  revision: number;
  updatedAt: string;
};
export type StaffInput = Omit<Staff, "revision" | "updatedAt"> & { expectedRevision: number };
export type DayShift = { start: string; end: string; breakMinutes: number };
export type DayShifts = Partial<Record<string, DayShift>>;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const text = (value: unknown, max: number, label: string) => {
  const result = typeof value === "string" ? value.trim() : "";
  if (result.length > max) throw new Error(`${label}은(는) ${max}자 이내로 입력해 주세요.`);
  return result;
};

export function emptyStaff(): Staff {
  return {
    id: "",
    name: "",
    role: "crew",
    crewDays: "",
    crewShift: "",
    phone: "",
    birthDate: "",
    workDays: [],
    start: "09:30",
    end: "21:00",
    breakMinutes: 60,
    dayShifts: {},
    hourlyWage: MINIMUM_WAGE,
    monthlySalary: MINIMUM_MONTHLY,
    hireDate: "",
    leaveDate: "",
    bank: "",
    accountNumber: "",
    accountHolder: "",
    taxType: "insurance",
    contract: false,
    address: "",
    contractSignedAt: "",
    memo: "",
    special: "",
    active: true,
    revision: 0,
    updatedAt: "",
  };
}

export function formatPhone(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  if (digits.length < 4) return digits;
  if (digits.length < 8) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, digits.length - 4)}-${digits.slice(-4)}`;
}
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const validDate = (value: string) => DATE.test(value) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
/** Whether the person works on this date: on/after the hire date and, if a leave date is set, on/before it; without a leave date the 퇴사 flag decides. */
export function employedOn(person: Pick<Staff, "active" | "hireDate" | "leaveDate">, date: string) {
  if (person.hireDate && date < person.hireDate) return false;
  return person.leaveDate ? date <= person.leaveDate : person.active;
}
/** Gross pay in won for worked minutes at an hourly wage, rounded to the won. */
export const payFor = (minutes: number, hourlyWage: number) => Math.round((minutes * hourlyWage) / 60);
export const won = (value: number) => `${value.toLocaleString("ko-KR")}원`;

/** YYMMDD with a real month/day (Feb 29 allowed; the century is unknown). */
export function validBirthDate(value: string) {
  if (!/^\d{6}$/.test(value)) return false;
  const month = Number(value.slice(2, 4));
  const day = Number(value.slice(4, 6));
  return month >= 1 && month <= 12 && day >= 1 && day <= [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}

/** 요일별 시간을 쓰는지(=모든 요일 같은 시간이 아닌지) */
export const hasDayShifts = (person: Pick<Staff, "dayShifts">) => Object.keys(person.dayShifts ?? {}).length > 0;
/** 그 요일의 근무 시간. 요일별 시간이 없으면 공통 시간. */
export function shiftOn(person: Pick<Staff, "start" | "end" | "breakMinutes" | "dayShifts">, weekday: number): DayShift {
  return person.dayShifts?.[String(weekday)] ?? { start: person.start, end: person.end, breakMinutes: person.breakMinutes };
}
export const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
/** 한 주 고정 근무 시간(분, 휴게 제외) */
export function weeklyMinutes(person: Pick<Staff, "workDays" | "start" | "end" | "breakMinutes" | "dayShifts">) {
  return person.workDays.reduce((sum, day) => {
    const shift = shiftOn(person, day);
    return sum + Math.max(0, toMinutes(shift.end) - toMinutes(shift.start) - shift.breakMinutes);
  }, 0);
}
/** 목록 표시용: "10:00~14:00" 또는 "월 10:00~14:00 · 수 17:00~21:00" */
export function scheduleTimesLabel(person: Pick<Staff, "workDays" | "start" | "end" | "breakMinutes" | "dayShifts">) {
  if (!hasDayShifts(person)) return `${person.start}~${person.end}`;
  return weekdayOrder
    .filter((day) => person.workDays.includes(day))
    .map((day) => {
      const shift = shiftOn(person, day);
      return `${weekdayLabels[day]} ${shift.start}~${shift.end}`;
    })
    .join(" · ");
}

/** The fixed-schedule shift for one person on one date, or null when they are not scheduled. */
export function fixedShift(person: Staff, date: string) {
  const weekday = weekdayOf(date);
  if (!employedOn(person, date) || !person.workDays.includes(weekday)) return null;
  const shift = shiftOn(person, weekday);
  return { id: `fix-${person.id}`.slice(0, 64), name: person.name, status: "work" as const, start: shift.start, end: shift.end, breakMinutes: shift.breakMinutes, note: "" };
}
export function monthDates(month: string) {
  const [year, index] = month.split("-").map(Number);
  const count = new Date(Date.UTC(year, index, 0)).getUTCDate();
  return Array.from({ length: count }, (_, day) => `${month}-${String(day + 1).padStart(2, "0")}`);
}

export function maskAccount(value: string) {
  return value.length <= 4 ? value : `${"•".repeat(Math.min(6, value.length - 4))}${value.slice(-4)}`;
}
/** 계좌번호 끝 숫자 count개만 가립니다(하이픈은 그대로). 예: 123456-01-987654 → 123456-01-987*** */
export function maskAccountTail(value: string, count = 3) {
  const chars = [...value];
  for (let index = chars.length - 1, left = count; index >= 0 && left > 0; index--) {
    if (/\d/.test(chars[index])) {
      chars[index] = "*";
      left--;
    }
  }
  return chars.join("");
}
/** 매니저 계정용: 근태에 필요한 이름·근무 일정·신고 유형만 남기고 급여·계좌·연락처·메모는 비웁니다. */
export function redactStaff(person: Staff): Staff {
  return {
    ...emptyStaff(),
    id: person.id, name: person.name, role: person.role, crewDays: person.crewDays, crewShift: person.crewShift, taxType: person.taxType, active: person.active,
    workDays: person.workDays, start: person.start, end: person.end, breakMinutes: person.breakMinutes, dayShifts: person.dayShifts,
    hireDate: person.hireDate, leaveDate: person.leaveDate, revision: person.revision, updatedAt: person.updatedAt,
    hourlyWage: 0, monthlySalary: 0,
  };
}
/** 크루 배지: "평/오픈", "주/all", "미들" 등. 매니저나 미지정이면 "" */
export function crewBadge(person: Pick<Staff, "role" | "crewDays" | "crewShift">) {
  if (person.role !== "crew") return "";
  return [person.crewDays ? crewDayShort[person.crewDays] : "", person.crewShift ? crewShiftTypes[person.crewShift] : ""].filter(Boolean).join("/");
}
export function workDaysLabel(days: number[]) {
  return weekdayOrder.filter((day) => days.includes(day)).map((day) => weekdayLabels[day]).join("·") || "미정";
}

export function validateStaff(input: unknown): StaffInput {
  if (!input || typeof input !== "object") throw new Error("직원 정보를 확인해 주세요.");
  const value = input as Record<string, unknown>;
  const name = text(value.name, 30, "이름");
  if (!name) throw new Error("직원 이름을 입력해 주세요.");
  const phone = text(value.phone, 20, "연락처");
  const birthDate = typeof value.birthDate === "string" ? value.birthDate.trim() : "";
  if (birthDate && !validBirthDate(birthDate)) throw new Error("생년월일은 911212처럼 6자리 숫자로 입력해 주세요.");
  if (phone && !/^0\d{1,2}-?\d{3,4}-?\d{4}$/.test(phone)) throw new Error("연락처 형식을 확인해 주세요. (예: 010-1234-5678)");
  if (!Array.isArray(value.workDays) || value.workDays.some((day) => !Number.isInteger(day) || day < 0 || day > 6))
    throw new Error("근무 요일을 다시 선택해 주세요.");
  const workDays = [...new Set(value.workDays as number[])].sort();
  const start = typeof value.start === "string" ? value.start : "";
  const end = typeof value.end === "string" ? value.end : "";
  const breakMinutes = Number(value.breakMinutes);
  if (!TIME.test(start) || !TIME.test(end)) throw new Error("고정 출근·퇴근 시간을 입력해 주세요.");
  if (toMinutes(end) <= toMinutes(start)) throw new Error("퇴근 시간이 출근 시간보다 늦어야 합니다.");
  if (!Number.isSafeInteger(breakMinutes) || breakMinutes < 0 || breakMinutes > toMinutes(end) - toMinutes(start))
    throw new Error("휴게 시간은 0분 이상, 근무 시간 이하로 입력해 주세요.");
  // 요일별 시간: 근무 요일에 해당하는 것만 남기고 각각 확인합니다.
  const dayShifts: DayShifts = {};
  const rawShifts = value.dayShifts && typeof value.dayShifts === "object" ? (value.dayShifts as Record<string, unknown>) : {};
  for (const day of workDays) {
    const raw = rawShifts[String(day)] as Record<string, unknown> | undefined;
    if (!raw) continue;
    const shift = { start: String(raw.start ?? ""), end: String(raw.end ?? ""), breakMinutes: Number(raw.breakMinutes) };
    const label = `${weekdayLabels[day]}요일`;
    if (!TIME.test(shift.start) || !TIME.test(shift.end)) throw new Error(`${label} 출근·퇴근 시간을 입력해 주세요.`);
    if (toMinutes(shift.end) <= toMinutes(shift.start)) throw new Error(`${label} 퇴근 시간이 출근 시간보다 늦어야 합니다.`);
    if (!Number.isSafeInteger(shift.breakMinutes) || shift.breakMinutes < 0 || shift.breakMinutes > toMinutes(shift.end) - toMinutes(shift.start))
      throw new Error(`${label} 휴게 시간은 0분 이상, 근무 시간 이하로 입력해 주세요.`);
    dayShifts[String(day)] = shift;
  }
  const hourlyWage = Number(value.hourlyWage);
  if (!Number.isSafeInteger(hourlyWage) || hourlyWage < 0 || hourlyWage > 1_000_000) throw new Error("시급은 0원 이상 100만 원 이하의 정수로 입력해 주세요.");
  if (typeof value.role !== "string" || !(value.role in staffRoles)) throw new Error("직원 유형(매니저/크루)을 선택해 주세요.");
  const role = value.role as StaffRole;
  const crewDays = role === "crew" && typeof value.crewDays === "string" && value.crewDays in crewDayTypes ? (value.crewDays as CrewDayType) : "";
  const crewShift = role === "crew" && typeof value.crewShift === "string" && value.crewShift in crewShiftTypes ? (value.crewShift as CrewShiftType) : "";
  const monthlySalary = Number(value.monthlySalary);
  if (!Number.isSafeInteger(monthlySalary) || monthlySalary < 0 || monthlySalary > 100_000_000) throw new Error("월급은 0원 이상 1억 원 이하의 정수로 입력해 주세요.");
  if (role === "manager" && monthlySalary === 0) throw new Error("매니저의 월급을 입력해 주세요.");
  const hireDate = typeof value.hireDate === "string" ? value.hireDate : "";
  const leaveDate = typeof value.leaveDate === "string" ? value.leaveDate : "";
  if ((hireDate && !validDate(hireDate)) || (leaveDate && !validDate(leaveDate))) throw new Error("입사일·퇴사일 날짜를 확인해 주세요.");
  if (hireDate && leaveDate && leaveDate < hireDate) throw new Error("퇴사일은 입사일 이후여야 합니다.");
  const accountNumber = text(value.accountNumber, 30, "계좌번호");
  if (accountNumber && !/^[0-9-]+$/.test(accountNumber)) throw new Error("계좌번호는 숫자와 하이픈(-)만 입력해 주세요.");
  if (typeof value.taxType !== "string" || !(value.taxType in taxTypes)) throw new Error("신고 유형을 선택해 주세요.");
  if (!Number.isSafeInteger(value.expectedRevision) || Number(value.expectedRevision) < 0) throw new Error("직원 정보 버전이 올바르지 않습니다. 다시 불러와 주세요.");
  const id = typeof value.id === "string" && /^[\w-]{0,64}$/.test(value.id) ? value.id : "";
  return {
    id,
    name,
    role,
    crewDays,
    crewShift,
    phone,
    birthDate,
    workDays,
    start,
    end,
    breakMinutes,
    dayShifts,
    hourlyWage,
    monthlySalary,
    hireDate,
    leaveDate,
    bank: text(value.bank, 20, "은행"),
    accountNumber,
    accountHolder: text(value.accountHolder, 30, "예금주"),
    taxType: value.taxType as TaxType,
    contract: value.contract === true,
    address: text(value.address, 200, "주소"),
    contractSignedAt: "",
    memo: text(value.memo, 500, "메모"),
    special: text(value.special, 500, "특이사항"),
    active: value.active !== false,
    expectedRevision: Number(value.expectedRevision),
  };
}
