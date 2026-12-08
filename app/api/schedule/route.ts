import { noStore } from "../../lib/server/admin-auth";
import { getAttendance } from "../../lib/server/attendance-repository";
import { getStaffSession } from "../../lib/server/staff-session";
import { koreaDate, type ScheduleDay, workedMinutes } from "../../lib/attendance";
import { fixedShift, maskAccountTail, monthDates } from "../../lib/staff";
import { calculatePay } from "../../lib/payroll";

// GET ?month=YYYY-MM → the signed-in employee's own month. Saved attendance wins; unsaved days fall back to the fixed schedule.
export async function GET(request: Request) {
  const person = await getStaffSession();
  if (!person) return Response.json({ error: "로그인이 필요합니다." }, { status: 401, headers: noStore });
  const month = new URL(request.url).searchParams.get("month") ?? "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return Response.json({ error: "월을 확인해 주세요." }, { status: 400, headers: noStore });
  // 직원 화면은 지난달·이번 달·다음 달만 볼 수 있습니다(한국 시간 기준).
  const thisMonth = koreaDate().slice(0, 7);
  const offset = (Number(month.slice(0, 4)) - Number(thisMonth.slice(0, 4))) * 12 + Number(month.slice(5, 7)) - Number(thisMonth.slice(5, 7));
  if (Math.abs(offset) > 1) return Response.json({ error: "지난달, 이번 달, 다음 달 일정만 볼 수 있어요." }, { status: 400, headers: noStore });
  try {
    const dates = monthDates(month);
    // Include the 6 days before the month so the first week's 주휴수당 sees the whole Mon–Sun week.
    const before = Array.from({ length: 6 }, (_, index) => {
      const value = new Date(`${dates[0]}T00:00:00Z`);
      value.setUTCDate(value.getUTCDate() - 6 + index);
      return value.toISOString().slice(0, 10);
    });
    const saved = new Map((await getAttendance(before[0], dates.at(-1)!)).map((day) => [day.date, day]));
    const all: ScheduleDay[] = [...before, ...dates].map((date) => {
      const record = saved.get(date);
      const entry = record ? record.entries.find((item) => item.name === person.name) : fixedShift(person, date);
      if (!entry) return { date, status: "off", start: "", end: "", minutes: 0, planned: !record, note: "" };
      return { date, status: entry.status, start: entry.start, end: entry.end, minutes: workedMinutes(entry), planned: !record, note: record ? entry.note : "" };
    });
    const days = all.filter((day) => day.date.startsWith(month));
    const minutes = days.reduce((sum, day) => sum + day.minutes, 0);
    const pay = calculatePay(
      all.map((day) => ({ date: day.date, minutes: day.minutes, absent: day.status === "absent" })),
      month,
      person,
    ); // 크루는 주휴수당(주 15시간 이상·결근 없음) 포함. 매니저는 월급에 포함이라 0.
    return Response.json(
      {
        name: person.name,
        month,
        days,
        hourlyWage: person.hourlyWage,
        monthlySalary: person.monthlySalary,
        role: person.role,
        taxType: person.taxType,
        pay,
        minutes,
        workDays: days.filter((day) => day.minutes > 0).length,
        // 근로계약서 작성 여부(전자 서명 또는 관리자가 "작성"으로 표시)
        contract: { signed: person.contract, signedAt: person.contractSignedAt },
        // 본인 급여 계좌. 끝 3자리는 가려서 보냅니다.
        account: person.accountNumber
          ? { bank: person.bank, number: maskAccountTail(person.accountNumber), holder: person.accountHolder || person.name }
          : null,
      },
      { headers: noStore },
    );
  } catch {
    return Response.json({ error: "일정을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요." }, { status: 503, headers: noStore });
  }
}
