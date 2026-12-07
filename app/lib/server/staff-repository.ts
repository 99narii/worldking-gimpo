import "server-only";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { emptyStaff, type DayShifts, type Staff, type StaffInput, type StaffRole, type TaxType } from "../staff";
import { getSupabase, hasSupabase } from "./supabase";

const directory = join(process.cwd(), ".local-data");
const path = join(directory, "staff.json");
let queue: Promise<unknown> = Promise.resolve();
export class StaffConflict extends Error {}
export class StaffSetupError extends Error {}
const conflictMessage = "다른 창에서 직원 정보가 변경되었습니다. 새로고침한 뒤 다시 확인해 주세요.";

async function readLocal(): Promise<Staff[]> {
  if (process.env.NODE_ENV === "production") throw new Error("운영 환경에서는 Supabase 연결이 필요합니다.");
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

type StaffRow = {
  id: string; name: string; role: StaffRole; crew_days: string | null; crew_shift: string | null; monthly_salary: number; phone: string; birth_date: string; work_days: number[]; start_time: string; end_time: string; break_minutes: number; day_shifts: DayShifts | null;
  hourly_wage: number; hire_date: string | null; leave_date: string | null;
  bank: string; account_number: string; account_holder: string; tax_type: TaxType; contract_signed: boolean;
  memo: string; special_notes: string; address: string | null; contract_signed_at: string | null; active: boolean; revision: number; updated_at: string;
};
const fromRow = (row: StaffRow): Staff => ({
  id: row.id, name: row.name, role: row.role, crewDays: (row.crew_days ?? "") as Staff["crewDays"], crewShift: (row.crew_shift ?? "") as Staff["crewShift"], monthlySalary: row.monthly_salary, phone: row.phone, birthDate: row.birth_date ?? "", workDays: row.work_days, start: row.start_time.slice(0, 5), end: row.end_time.slice(0, 5),
  breakMinutes: row.break_minutes, dayShifts: row.day_shifts ?? {}, hourlyWage: row.hourly_wage, hireDate: row.hire_date ?? "", leaveDate: row.leave_date ?? "", bank: row.bank, accountNumber: row.account_number, accountHolder: row.account_holder, taxType: row.tax_type,
  contract: row.contract_signed, address: row.address ?? "", contractSignedAt: row.contract_signed_at ?? "", memo: row.memo, special: row.special_notes, active: row.active, revision: row.revision, updatedAt: row.updated_at,
});
const byName = (a: Staff, b: Staff) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, "ko");

export async function getStaff(): Promise<Staff[]> {
  if (!hasSupabase()) {
    await queue;
    // Records saved before newer fields existed get their defaults (e.g. minimum wage).
    return (await readLocal()).map((item) => ({ ...emptyStaff(), ...item })).sort(byName);
  }
  const { data, error } = await getSupabase().from("staff").select("*");
  if (error) throw new Error("직원 정보를 불러오지 못했습니다. Supabase에 schema.sql 적용 여부를 확인해 주세요.");
  return (data as StaffRow[]).map(fromRow).sort(byName);
}

/** Creates (empty id) or updates one staff member; returns its id. */
export async function saveStaff(input: StaffInput, actorId: string): Promise<string> {
  const { expectedRevision, ...staff } = input;
  if (hasSupabase()) {
    const { data, error } = await getSupabase().rpc("save_staff", {
      p_id: staff.id || null, p_name: staff.name, p_role: staff.role, p_crew_days: staff.crewDays, p_crew_shift: staff.crewShift, p_monthly_salary: staff.monthlySalary, p_phone: staff.phone, p_birth_date: staff.birthDate, p_work_days: staff.workDays, p_start: staff.start, p_end: staff.end,
      p_break_minutes: staff.breakMinutes, p_day_shifts: staff.dayShifts, p_hourly_wage: staff.hourlyWage, p_hire_date: staff.hireDate || null, p_leave_date: staff.leaveDate || null, p_bank: staff.bank, p_account_number: staff.accountNumber, p_account_holder: staff.accountHolder,
      p_tax_type: staff.taxType, p_contract: staff.contract, p_address: staff.address, p_memo: staff.memo, p_special: staff.special, p_active: staff.active,
      p_expected_revision: expectedRevision, p_actor: actorId,
    });
    if (error?.code === "40001") throw new StaffConflict(conflictMessage);
    if (error?.code === "23505") throw new Error("같은 이름의 직원이 이미 있습니다. 구분할 수 있게 이름을 바꿔 주세요.");
    // 함수·칸이 없으면(PGRST202 / 42703 / 42883) DB 설정이 코드보다 예전 버전인 것입니다.
    if (error && ["PGRST202", "42703", "42883"].includes(error.code)) throw new StaffSetupError("Supabase 설정이 최신이 아니에요. SQL Editor에서 supabase/schema.sql을 다시 실행해 주세요.");
    if (error) throw new Error("직원 정보를 저장하지 못했습니다. 입력값과 Supabase 연결을 확인해 주세요.");
    return data as string;
  }
  const operation = queue.then(async () => {
    const list = await readLocal();
    const existing = staff.id ? list.find((item) => item.id === staff.id) : undefined;
    if (staff.id && !existing) throw new StaffConflict("삭제되었거나 찾을 수 없는 직원입니다. 새로고침해 주세요.");
    if ((existing?.revision ?? 0) !== expectedRevision) throw new StaffConflict(conflictMessage);
    if (list.some((item) => item.id !== staff.id && item.name === staff.name)) throw new Error("같은 이름의 직원이 이미 있습니다. 구분할 수 있게 이름을 바꿔 주세요.");
    const next: Staff = { ...staff, id: staff.id || randomUUID(), revision: expectedRevision + 1, updatedAt: new Date().toISOString() };
    const result = [...list.filter((item) => item.id !== next.id), next];
    await mkdir(directory, { recursive: true });
    const temporary = `${path}.${randomUUID()}.tmp`;
    await writeFile(temporary, JSON.stringify(result, null, 2), { mode: 0o600 });
    await rename(temporary, path);
    return next.id;
  });
  queue = operation.catch(() => {});
  return operation;
}
