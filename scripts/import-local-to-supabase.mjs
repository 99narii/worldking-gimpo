// 개발용 .local-data 의 직원·근태 기록을 Supabase로 옮깁니다. (한 번만 실행)
// 사용법: node --env-file=.env.local scripts/import-local-to-supabase.mjs
// - 같은 이름의 직원이 이미 있으면 건너뜁니다. 근태는 Supabase에 아직 없는 날짜만 넣습니다.
// - 근태 기록은 직원 이름으로 연결되므로 직원 ID가 바뀌어도 문제없습니다.
import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import WebSocket from "ws";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY 가 없습니다. .env.local 에서 주석(#)을 풀었는지 확인하세요.");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, realtime: { transport: WebSocket } });

async function readJson(name) {
  try {
    return JSON.parse(await readFile(new URL(`../.local-data/${name}`, import.meta.url), "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

const { data: admins, error: adminError } = await db.from("admin_users").select("id,username").eq("enabled", true).limit(1);
if (adminError) throw new Error(`admin_users 조회 실패 (schema.sql 실행 여부 확인): ${adminError.message}`);
if (!admins.length) throw new Error("관리자 계정이 없습니다. 먼저 admin-account.sql 을 실행하세요.");
const actor = admins[0].id;

// 직원
const { data: existingStaff, error: staffError } = await db.from("staff").select("name");
if (staffError) throw new Error(`staff 조회 실패: ${staffError.message}`);
const names = new Set(existingStaff.map((row) => row.name));
for (const s of await readJson("staff.json")) {
  if (names.has(s.name)) {
    console.log(`직원 건너뜀(이미 있음): ${s.name}`);
    continue;
  }
  const { error } = await db.rpc("save_staff", {
    p_id: null, p_name: s.name, p_role: s.role ?? "crew", p_crew_days: s.crewDays ?? "", p_crew_shift: s.crewShift ?? "", p_monthly_salary: s.monthlySalary ?? 2156880, p_phone: s.phone ?? "", p_birth_date: s.birthDate ?? "",
    p_work_days: s.workDays ?? [], p_start: s.start, p_end: s.end, p_break_minutes: s.breakMinutes ?? 0, p_day_shifts: s.dayShifts ?? {}, p_hourly_wage: s.hourlyWage ?? 10320,
    p_hire_date: s.hireDate || null, p_leave_date: s.leaveDate || null, p_bank: s.bank ?? "", p_account_number: s.accountNumber ?? "", p_account_holder: s.accountHolder ?? "",
    p_tax_type: s.taxType ?? "insurance", p_contract: Boolean(s.contract), p_memo: s.memo ?? "", p_special: s.special ?? "", p_active: s.active !== false,
    p_expected_revision: 0, p_actor: actor,
  });
  if (error) throw new Error(`직원 저장 실패 (${s.name}): ${error.message}`);
  console.log(`직원 옮김: ${s.name}`);
}

// 근태
const { data: existingDays, error: dayError } = await db.from("attendance_days").select("work_date");
if (dayError) throw new Error(`attendance_days 조회 실패: ${dayError.message}`);
const dates = new Set(existingDays.map((row) => row.work_date));
let moved = 0;
for (const day of await readJson("attendance.json")) {
  if (dates.has(day.date)) continue;
  const { error } = await db.rpc("save_attendance_day", { p_date: day.date, p_entries: day.entries, p_expected_revision: 0, p_actor: actor });
  if (error) throw new Error(`근태 저장 실패 (${day.date}): ${error.message}`);
  moved++;
}
console.log(`근태 ${moved}일치 옮김 (이미 있던 날짜는 건너뜀)`);
