import "server-only";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import type { AttendanceDay, validateAttendanceDay } from "../attendance";
import { getSupabase, hasSupabase } from "./supabase";

const directory = join(process.cwd(), ".local-data");
const path = join(directory, "attendance.json");
let queue: Promise<unknown> = Promise.resolve();
export class AttendanceConflict extends Error {}
const conflictMessage = "다른 창에서 근태가 변경되었습니다. 새로고침한 뒤 다시 확인해 주세요.";

async function readLocal(): Promise<AttendanceDay[]> {
  if (process.env.NODE_ENV === "production") throw new Error("운영 환경에서는 Supabase 연결이 필요합니다.");
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

export async function getAttendance(from: string, to: string): Promise<AttendanceDay[]> {
  if (!hasSupabase()) {
    await queue;
    return (await readLocal()).filter((day) => day.date >= from && day.date <= to);
  }
  const { data, error } = await getSupabase()
    .from("attendance_days")
    .select("work_date,entries,revision,updated_at")
    .gte("work_date", from)
    .lte("work_date", to)
    .order("work_date", { ascending: false });
  if (error) throw new Error("근태를 불러오지 못했습니다. Supabase에 06-attendance.sql 적용 여부를 확인해 주세요.");
  return data.map((item) => ({ date: item.work_date, entries: item.entries, revision: item.revision, updatedAt: item.updated_at }));
}

export async function saveAttendance(input: ReturnType<typeof validateAttendanceDay>, actorId: string): Promise<void> {
  if (hasSupabase()) {
    const { error } = await getSupabase().rpc("save_attendance_day", {
      p_date: input.date,
      p_entries: input.entries,
      p_expected_revision: input.expectedRevision,
      p_actor: actorId,
    });
    if (error?.code === "40001") throw new AttendanceConflict(conflictMessage);
    if (error) throw new Error("근태를 저장하지 못했습니다. 입력값과 Supabase 연결을 확인해 주세요.");
    return;
  }
  const operation = queue.then(async () => {
    const days = await readLocal();
    const existing = days.find((day) => day.date === input.date);
    if ((existing?.revision ?? 0) !== input.expectedRevision) throw new AttendanceConflict(conflictMessage);
    const next: AttendanceDay = { date: input.date, entries: input.entries, revision: input.expectedRevision + 1, updatedAt: new Date().toISOString() };
    // An emptied day stays as a record so the monthly fixed-schedule fill does not re-create it.
    const result = [...days.filter((day) => day.date !== input.date), next].sort((a, b) => b.date.localeCompare(a.date));
    await mkdir(directory, { recursive: true });
    const temporary = `${path}.${randomUUID()}.tmp`;
    await writeFile(temporary, JSON.stringify(result, null, 2), { mode: 0o600 });
    await rename(temporary, path);
  });
  queue = operation.catch(() => {});
  await operation;
}

/**
 * Saves the fixed schedule for every day of the month that has no saved record yet.
 * Days already saved (even if emptied) are never overwritten. Returns how many days were created.
 */
export async function fillMonthFromSchedule(days: { date: string; entries: AttendanceDay["entries"] }[], actorId: string): Promise<number> {
  if (!days.length) return 0;
  if (hasSupabase()) {
    let created = 0;
    for (const day of days) {
      const { error } = await getSupabase().rpc("save_attendance_day", { p_date: day.date, p_entries: day.entries, p_expected_revision: 0, p_actor: actorId });
      if (error?.code === "40001") continue; // saved meanwhile in another window: keep it
      if (error) throw new Error("근태를 저장하지 못했습니다. 입력값과 Supabase 연결을 확인해 주세요.");
      created += 1;
    }
    return created;
  }
  const operation = queue.then(async () => {
    const current = await readLocal();
    const existing = new Set(current.map((day) => day.date));
    const now = new Date().toISOString();
    const added = days.filter((day) => !existing.has(day.date)).map((day) => ({ ...day, revision: 1, updatedAt: now }));
    if (!added.length) return 0;
    const result = [...current, ...added].sort((a, b) => b.date.localeCompare(a.date));
    await mkdir(directory, { recursive: true });
    const temporary = `${path}.${randomUUID()}.tmp`;
    await writeFile(temporary, JSON.stringify(result, null, 2), { mode: 0o600 });
    await rename(temporary, path);
    return added.length;
  });
  queue = operation.catch(() => {});
  return operation;
}

