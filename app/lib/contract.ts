// 전자 근로계약서: 직원 근무 조건 → 계약서 조항.
// 웹 화면(/contract)과 서버가 만드는 이미지가 같은 함수를 써서 항상 같은 내용이 됩니다.
// 양식: 크루(시급제) = 고용노동부 "단시간근로자 표준근로계약서", 매니저(월급제) = "표준근로계약서(기간의 정함이 있는 경우)" 구성을 따른 기본 문구입니다.
// 실제 사용 전 노무 검토를 권합니다.
import { STORE_INFO } from "./site-info";
import { MINIMUM_WAGE, shiftOn, type Staff, type TaxType, weekdayLabels, weekdayOrder } from "./staff";

export const CONTRACT_TITLE = "단시간근로자 표준근로계약서";
/** 매니저(월급제): 계약직 표준근로계약서 */
export const MANAGER_CONTRACT_TITLE = "표준근로계약서(기간의 정함이 있는 경우)";
/** 매니저 수습기간(개월). 수습 후 계약기간을 협의해 계약서를 다시 작성합니다. */
export const MANAGER_PROBATION_MONTHS = 1;
export const CONTRACT_LINK_DAYS = 7;
export const CONTRACT_MAX_FAILURES = 5;

export type ContractDay = { day: string; start: string; end: string; breakMinutes: number; minutes: number };
export type ContractTerms = {
  version: 1;
  title: string;
  employer: { name: string; address: string; phone: string; representative: string };
  employee: { name: string; phone: string };
  startDate: string;
  endDate: string;
  /** 계약 만료 시 상호 협의하에 같은 조건으로 자동 연장 */
  autoRenew: boolean;
  workplace: string;
  duties: string;
  schedule: ContractDay[];
  weeklyMinutes: number;
  wage: { basis: "hourly" | "monthly"; amount: number };
  payDay: number;
  taxType: TaxType;
};
/** 서명할 때 근로자가 입력하는 값 */
export type ContractSigner = { name: string; birthDate: string; bank: string; accountNumber: string; accountHolder: string; address: string; phone: string };

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const hoursLabel = (minutes: number) => `${Math.floor(minutes / 60)}시간${minutes % 60 ? ` ${minutes % 60}분` : ""}`;
const won = (value: number) => `${value.toLocaleString("ko-KR")}원`;
/** 시작일부터 n개월 뒤 전날 (2026-12-08 + 1개월 → 2027-01-07). 시작일이 없으면 "" */
export function contractEnd(start: string, months: number) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return "";
  const [year, month, day] = start.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate();
  // 1월 31일 + 1개월처럼 날짜가 없으면 그 달 말일 다음 날을 기준으로 맞춥니다.
  const end = new Date(Date.UTC(year, month - 1 + months, Math.min(day, lastDay)));
  if (day > lastDay) end.setUTCDate(end.getUTCDate() + 1);
  end.setUTCDate(end.getUTCDate() - 1);
  return end.toISOString().slice(0, 10);
}
export const koreanDate = (date: string) => (date ? `${date.slice(0, 4)}년 ${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일` : "");

/** 직원 정보 → 계약 조건 (서명 링크 발급·확인·서명 때 서버에서 다시 계산해 비교합니다) */
export function buildContractTerms(person: Staff): ContractTerms {
  const schedule = weekdayOrder
    .filter((day) => person.workDays.includes(day))
    .map((day) => {
      const shift = shiftOn(person, day);
      return { day: weekdayLabels[day], start: shift.start, end: shift.end, breakMinutes: shift.breakMinutes, minutes: Math.max(0, toMinutes(shift.end) - toMinutes(shift.start) - shift.breakMinutes) };
    });
  const manager = person.role === "manager";
  return {
    version: 1,
    title: manager ? MANAGER_CONTRACT_TITLE : CONTRACT_TITLE,
    employer: { name: STORE_INFO.name, address: STORE_INFO.address.replace(/,?\s*지하\s*(\d+)층/, ", B$1"), phone: STORE_INFO.phone, representative: STORE_INFO.representative },
    employee: { name: person.name, phone: person.phone },
    startDate: person.hireDate,
    // 퇴사일이 정해져 있으면 그날까지.
    // 크루: 기본 계약기간(store-info.json contract.periodMonths, 기본 1개월) 후 자동 연장
    // 매니저: 수습 1개월까지. 이후 계약기간을 협의해 새 계약서를 작성(자동 연장 없음)
    endDate: person.leaveDate || contractEnd(person.hireDate, manager ? MANAGER_PROBATION_MONTHS : STORE_INFO.contract.periodMonths),
    autoRenew: !manager && !person.leaveDate,
    workplace: STORE_INFO.contract.workplace,
    duties: STORE_INFO.contract.duties,
    schedule,
    weeklyMinutes: schedule.reduce((sum, day) => sum + day.minutes, 0),
    wage: person.role === "manager" ? { basis: "monthly", amount: person.monthlySalary } : { basis: "hourly", amount: person.hourlyWage },
    payDay: STORE_INFO.contract.payDay,
    taxType: person.taxType,
  };
}

/** 계약서를 보낼 수 없는 이유(없으면 빈 배열) */
export function contractProblems(person: Staff): string[] {
  const problems: string[] = [];
  if (!person.phone) problems.push("연락처가 없어요. 직원이 이름·연락처로 본인 확인을 해야 해요.");
  if (!person.hireDate) problems.push("입사일(근로개시일)을 입력해 주세요.");
  if (!person.workDays.length) problems.push("고정 근무 요일과 시간을 입력해 주세요.");
  if (person.role === "crew" && person.hourlyWage < MINIMUM_WAGE) problems.push(`시급이 최저시급(${won(MINIMUM_WAGE)})보다 낮아요.`);
  if (person.role === "manager" && !person.monthlySalary) problems.push("월급을 입력해 주세요.");
  if (!person.active) problems.push("퇴사 처리된 직원이에요.");
  return problems;
}

const insurance = (taxType: TaxType) => {
  // 산재보험은 고용 형태와 관계없이 적용됩니다.
  const all = taxType === "insurance";
  const employment = all || taxType === "daily";
  // 기호(☑☐)는 계약서 이미지 글꼴에 없어 글자로 표시합니다.
  const mark = (on: boolean) => (on ? "적용" : "미적용");
  return [`고용보험 ${mark(employment)}`, `산재보험 ${mark(true)}`, `국민연금 ${mark(all)}`, `건강보험 ${mark(all)}`].join(" · ");
};

/** lines 안의 **굵게** 표시는 계약서 화면·이미지에서 굵은 글씨로 보입니다. */
export type ContractClause = { title: string; lines: string[]; table?: ContractDay[] };
/** "**굵게**" 표시를 [{ text, bold }] 조각으로 나눕니다. */
export const lineParts = (line: string) => line.split(/\*\*(.+?)\*\*/).map((text, index) => ({ text, bold: index % 2 === 1 })).filter((part) => part.text);

/** 계약서 본문 조항 */
export function contractClauses(terms: ContractTerms): ContractClause[] {
  // 매니저(월급제) = 계약직 표준근로계약서, 크루(시급제) = 단시간근로자 표준근로계약서
  const manager = terms.wage.basis === "monthly";
  return [
    {
      title: "1. 근로계약기간",
      lines: [
        `${koreanDate(terms.startDate)}부터 ${terms.endDate ? `${koreanDate(terms.endDate)}까지` : "기간의 정함이 없음"}${manager ? ` (수습기간 ${MANAGER_PROBATION_MONTHS}개월)` : ""}`,
        ...(manager ? [`${MANAGER_PROBATION_MONTHS}개월 수습기간 이후 사업주와 근로자가 계약기간을 협의하여 근로계약서를 다시 작성한다.`] : []),
        ...(terms.autoRenew ? ["계약기간이 만료되는 경우 사업주와 근로자가 상호 협의하여 같은 조건으로 계약기간을 자동 연장한다."] : []),
      ],
    },
    { title: "2. 근무장소", lines: [terms.workplace] },
    { title: "3. 업무의 내용", lines: [terms.duties] },
    {
      title: manager ? "4. 근로일 및 근로시간" : "4. 근로일 및 근로일별 근로시간",
      lines: [
        `1주 소정근로시간: ${hoursLabel(terms.weeklyMinutes)}`,
        "근로일 및 근로시간은 최소 7일 이전에 사업주와 근로자가 상호 협의하여 동의한 경우 변경할 수 있음",
        "휴게시간: 무급이며, 근로시간 도중에 상호 협의하에 부여함",
        ...(manager ? [] : ["업무상 부득이하게 휴게시간을 사용하지 못한 경우 그 시간은 근로시간으로 보아 임금을 지급함"]),
        // 크루(단시간근로자): 소정근로시간 초과 근로는 동의가 있어야 하고 1주 12시간 한도(기간제법 제6조)
        ...(manager ? [] : ["연장·추가 근무: 소정근로시간을 초과하는 근무는 사업주와 근로자가 상호 협의하여 근로자가 동의한 경우에 한하여 1주 12시간 이내에서 할 수 있음"]),
        manager
          ? "주휴일: 1주 동안의 소정근로일을 개근한 경우 유급 주휴일을 부여함"
          : "주휴일: 1주 동안의 소정근로일을 개근하고 1주 소정근로시간이 15시간 이상인 경우 유급 주휴일을 부여함",
      ],
      table: terms.schedule,
    },
    {
      title: "5. 임금",
      lines: manager
        ? [
            `월급: **${won(terms.wage.amount)}** (주휴수당 포함)`,
            "상여금 및 기타 급여(제수당 등): 근로기준법령에 의함",
            `임금지급일: 매월 ${terms.payDay}일 (휴일인 경우 전일 지급)`,
            "지급방법: 근로자 명의 예금통장에 입금",
          ]
        : [
            `시간급: **${won(terms.wage.amount)}**`,
            "상여금: 없음 · 기타 급여(제수당 등): 주휴수당 등 근로기준법에 따른 수당 지급",
            "연장·추가 근무에 대한 임금: 근로기준법 등 관계 법령에서 정하는 바에 따라 가산하여 지급",
            `임금지급일: 매월 ${terms.payDay}일 (휴일인 경우 전일 지급)`,
            "지급방법: 근로자 명의 예금통장에 입금",
          ],
    },
    { title: "6. 연차유급휴가", lines: [manager ? "근로기준법령에 의함" : "통상근로자의 근로시간에 비례하여 근로기준법에 따라 부여함"] },
    { title: "7. 사회보험 적용여부", lines: [insurance(terms.taxType)] },
    { title: "8. 근로계약서 교부", lines: ["사업주는 근로계약을 체결함과 동시에 본 계약서를 사본하여 근로자의 교부 요구와 관계없이 근로자에게 교부함(전자문서 교부 포함)"] },
    { title: "9. 근로계약, 취업규칙 등의 성실한 이행의무", lines: ["사업주와 근로자는 각자가 근로계약, 취업규칙, 단체협약을 지키고 성실하게 이행하여야 함"] },
    // 퇴사 통보 기간: 크루(시급제) 최소 7일 전, 매니저(월급제) 최소 1개월 전
    { title: "10. 퇴직", lines: [`근로자와 사업주는 근로계약을 종료(퇴사)하고자 하는 경우 상호 간 최소 ${manager ? "1개월" : "7일"} 전에 상대방에게 통보하여야 함`] },
    { title: "11. 기타", lines: [manager ? "이 계약에 정함이 없는 사항은 근로기준법 등 관계 법령에 의함" : "이 계약에 정함이 없는 사항은 근로기준법령에 의함"] },
  ];
}

export const scheduleRowLabel = (row: ContractDay) => `${row.day}요일  ${row.start} ~ ${row.end}  (휴게 ${row.breakMinutes}분, 근로 ${hoursLabel(row.minutes)})`;
export const contractIntro = (terms: ContractTerms) =>
  `${terms.employer.name}(이하 "사업주"라 함)과(와) ${terms.employee.name}(이하 "근로자"라 함)은(는) 다음과 같이 근로계약을 체결한다.`;
