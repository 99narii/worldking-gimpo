// 변경 기록(audit_logs)의 이전/이후 값을 사람이 읽는 문장으로 바꿉니다.
import { attendanceStatuses } from "./attendance";
import { reservationStatuses, reservationTypes } from "./site-data";
import { crewDayTypes, crewShiftTypes, staffRoles, taxTypes, weekdayLabels, weekdayOrder } from "./staff";

type Row = Record<string, unknown> | null;
export type AuditInput = { table: string; operation: "INSERT" | "UPDATE" | "DELETE"; before: Row; after: Row };
export type AuditCategory = "sales" | "attendance" | "reservations" | "staff" | "payroll" | "content";
export type AuditView = { category: AuditCategory; categoryLabel: string; action: string; title: string; changes: string[] };

export const auditCategories: Record<AuditCategory, string> = { sales: "매출", attendance: "근태", reservations: "예약", staff: "직원", payroll: "급여", content: "콘텐츠" };

const won = (value: unknown) => `${Number(value ?? 0).toLocaleString("ko-KR")}원`;
const time = (value: unknown) => (typeof value === "string" ? value.slice(0, 5) : "");
const dateLabel = (value: unknown) => {
  const text = String(value ?? "");
  return /^\d{4}-\d{2}-\d{2}/.test(text) ? `${Number(text.slice(5, 7))}월 ${Number(text.slice(8, 10))}일` : text;
};
const days = (value: unknown) =>
  Array.isArray(value) ? weekdayOrder.filter((day) => value.includes(day)).map((day) => weekdayLabels[day]).join("·") || "없음" : "없음";
const yesNo = (value: unknown) => (value ? "예" : "아니오");
const plain = (value: unknown) => (value === null || value === undefined || value === "" ? "없음" : String(value));
const dayShifts = (value: unknown) => {
  const shifts = (value ?? {}) as Record<string, { start: string; end: string }>;
  const keys = weekdayOrder.filter((day) => shifts[String(day)]);
  return keys.length ? keys.map((day) => `${weekdayLabels[day]} ${shifts[String(day)].start}~${shifts[String(day)].end}`).join(", ") : "모든 요일 같은 시간";
};

type Field = { label: string; format?: (value: unknown) => string; changedOnly?: boolean };
// 표별로 보여 줄 칸과 표시 방법. 여기에 없는 칸(버전·시각·작성자 등)은 보여 주지 않습니다.
const FIELDS: Record<string, Record<string, Field>> = {
  daily_sales: {
    card: { label: "카드", format: won }, cash: { label: "현금", format: won }, transfer: { label: "계좌이체", format: won },
    other: { label: "기타", format: won }, refund: { label: "환불", format: won }, note: { label: "메모" },
  },
  reservations: {
    status: { label: "상태", format: (v) => reservationStatuses[v as keyof typeof reservationStatuses] ?? plain(v) },
    visit_date: { label: "방문일", format: dateLabel }, visit_time: { label: "시작", format: time }, end_time: { label: "종료", format: time },
    party_room: { label: "룸" }, reservation_type: { label: "종류", format: (v) => reservationTypes[v as keyof typeof reservationTypes] ?? plain(v) },
    full_rental: { label: "전체 대관", format: (v) => (v ? "예" : "아니요") },
    children: { label: "어린이", format: (v) => `${v}명` }, adults: { label: "보호자", format: (v) => `${v}명` },
  },
  staff: {
    name: { label: "이름" }, role: { label: "유형", format: (v) => staffRoles[v as keyof typeof staffRoles] ?? plain(v) },
    crew_days: { label: "근무 구분", format: (v) => crewDayTypes[v as keyof typeof crewDayTypes] ?? "미지정" },
    crew_shift: { label: "타임", format: (v) => crewShiftTypes[v as keyof typeof crewShiftTypes] ?? "미지정" },
    work_days: { label: "근무 요일", format: days }, start_time: { label: "출근", format: time }, end_time: { label: "퇴근", format: time },
    break_minutes: { label: "휴게", format: (v) => `${v}분` }, day_shifts: { label: "요일별 시간", format: dayShifts },
    hourly_wage: { label: "시급", format: won }, monthly_salary: { label: "월급", format: won },
    tax_type: { label: "신고 유형", format: (v) => taxTypes[v as keyof typeof taxTypes] ?? plain(v) },
    hire_date: { label: "입사일", format: plain }, leave_date: { label: "퇴사일", format: plain },
    bank: { label: "은행", format: plain }, account_holder: { label: "예금주", format: plain },
    contract_signed: { label: "근로계약서", format: (v) => (v ? "작성" : "미작성") }, active: { label: "재직", format: yesNo },
    memo: { label: "메모", changedOnly: true }, special_notes: { label: "특이사항", changedOnly: true },
  },
  payslips: {
    pay_date: { label: "지급일", format: plain }, gross: { label: "지급 합계", format: won }, total_deduction: { label: "공제 합계", format: won },
    net: { label: "실지급", format: won }, earnings: { label: "지급 항목", changedOnly: true }, deductions: { label: "공제 항목", changedOnly: true }, note: { label: "메모", changedOnly: true },
  },
  content: {
    title: { label: "제목" }, body: { label: "내용", changedOnly: true }, enabled: { label: "공개", format: yesNo }, pinned: { label: "상단 고정", format: yesNo },
    posted_on: { label: "등록일", format: plain }, starts_on: { label: "시작일", format: plain }, ends_on: { label: "종료일", format: plain },
    image_url: { label: "이미지", changedOnly: true }, link_url: { label: "연결 주소", format: plain }, sort_order: { label: "순서", format: (v) => `${Number(v) + 1}번째` },
  },
};
const fieldsOf = (table: string) => FIELDS[table] ?? (["notices", "events", "popups"].includes(table) ? FIELDS.content : {});

function fieldChanges(table: string, before: Row, after: Row) {
  const lines: string[] = [];
  for (const [key, field] of Object.entries(fieldsOf(table))) {
    const a = before?.[key];
    const b = after?.[key];
    if (JSON.stringify(a ?? null) === JSON.stringify(b ?? null)) continue;
    const format = field.format ?? plain;
    lines.push(field.changedOnly ? `${field.label} 변경` : `${field.label} ${format(a)} → ${format(b)}`);
  }
  return lines;
}

type Entry = { name: string; status: keyof typeof attendanceStatuses; start: string; end: string; breakMinutes: number; note: string };
const shift = (entry: Entry) =>
  entry.status === "off" || entry.status === "absent" ? attendanceStatuses[entry.status] : `${attendanceStatuses[entry.status] ?? entry.status} ${entry.start}-${entry.end}${entry.breakMinutes ? ` (휴게 ${entry.breakMinutes}분)` : ""}`;
function attendanceChanges(before: Row, after: Row) {
  const list = (row: Row) => ((row?.entries as Entry[]) ?? []).filter((entry) => entry.name);
  const previous = new Map(list(before).map((entry) => [entry.name, entry]));
  const next = new Map(list(after).map((entry) => [entry.name, entry]));
  const lines: string[] = [];
  for (const [name, entry] of next) {
    const old = previous.get(name);
    if (!old) lines.push(`+ ${name} ${shift(entry)}`);
    else if (shift(old) !== shift(entry) || old.note !== entry.note) lines.push(`${name} ${shift(old)} → ${shift(entry)}${old.note !== entry.note ? ` · 메모 "${entry.note || "없음"}"` : ""}`);
  }
  for (const [name, entry] of previous) if (!next.has(name)) lines.push(`− ${name} (${shift(entry)}) 삭제`);
  return lines;
}

export function describeAudit({ table, operation, before, after }: AuditInput): AuditView {
  const row = after ?? before ?? {};
  const action = operation === "INSERT" ? "추가" : operation === "DELETE" ? "삭제" : "수정";
  if (table === "daily_sales") {
    return { category: "sales", categoryLabel: "매출", action, title: `${dateLabel(row.sale_date)} 매출`, changes: operation === "DELETE" ? ["매출 기록 삭제"] : fieldChanges(table, before, after) };
  }
  if (table === "attendance_days") {
    const changes = attendanceChanges(before, after);
    return { category: "attendance", categoryLabel: "근태", action, title: `${dateLabel(row.work_date)} 근태`, changes: changes.length ? changes : ["근무자 없음으로 저장"] };
  }
  if (table === "reservations") {
    const room = row.party_room ? ` ${row.party_room}` : "";
    const title = `${dateLabel(row.visit_date)} ${time(row.visit_time)}${row.end_time ? `-${time(row.end_time)}` : ""}${room} 예약`;
    if (operation === "INSERT") {
      const type = reservationTypes[row.reservation_type as keyof typeof reservationTypes] ?? "";
      return { category: "reservations", categoryLabel: "예약", action: "접수", title, changes: [`${type} · 어린이 ${row.children}명 · 보호자 ${row.adults}명`] };
    }
    if (operation === "DELETE") return { category: "reservations", categoryLabel: "예약", action, title, changes: [row.status === "completed" ? "이용 완료 1개월 경과로 정리" : "예약 삭제"] };
    return { category: "reservations", categoryLabel: "예약", action, title, changes: fieldChanges(table, before, after) };
  }
  if (table === "payslips") {
    const month = String(row.pay_month ?? "");
    const title = `${plain(row.staff_name)} ${month.slice(0, 4)}년 ${Number(month.slice(5, 7))}월분 급여명세서`;
    if (operation === "INSERT") return { category: "payroll", categoryLabel: "급여", action: "지급 완료", title, changes: [`실지급 ${won(row.net)} (지급 ${won(row.gross)} − 공제 ${won(row.total_deduction)}) · 지급일 ${plain(row.pay_date)}`] };
    if (operation === "DELETE") return { category: "payroll", categoryLabel: "급여", action: "지급 취소", title, changes: [`실지급 ${won(row.net)} 명세서 삭제`] };
    return { category: "payroll", categoryLabel: "급여", action, title, changes: fieldChanges(table, before, after) };
  }
  if (table === "staff") {
    const changes = operation === "UPDATE" ? fieldChanges(table, before, after) : [operation === "INSERT" ? "직원 등록" : "직원 삭제"];
    return { category: "staff", categoryLabel: "직원", action, title: `직원 ${plain(row.name)}`, changes };
  }
  const kind = table === "notices" ? "소식" : table === "events" ? "이벤트" : table === "popups" ? "팝업" : table;
  const changes = operation === "UPDATE" ? fieldChanges(table, before, after) : [operation === "INSERT" ? `${kind} 등록` : `${kind} 삭제`];
  return { category: "content", categoryLabel: kind, action, title: `${kind} "${plain(row.title)}"`, changes };
}
