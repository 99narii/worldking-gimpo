import "server-only";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { assertReservationCapacity } from "../reservation-capacity";
import { canChangeReservation, changeReservationStatuses, type ReservationAction } from "../reservation-status";
import { completedCutoff, pruneOldCompleted, type Reservation } from "../site-data";
import { getSupabase, hasSupabase } from "./supabase";

const directory = join(process.cwd(), ".local-data");
const path = join(directory, "reservations.json");
let queue: Promise<unknown> = Promise.resolve();
export class ReservationRejected extends Error {}

type Row = {
  id: string; visit_date: string; visit_time: string; end_time: string | null; visitor_name: string; phone: string;
  children: number; adults: number; reservation_type: Reservation["type"]; party_room: string | null; status: Reservation["status"];
};
const hhmm = (time: string) => time.slice(0, 5);
const formatPhone = (digits: string) => digits.replace(/^(\d{3})(\d{3,4})(\d{4})$/, "$1-$2-$3");
const fromRow = (row: Row): Reservation => ({
  id: row.id, date: row.visit_date, time: hhmm(row.visit_time), ...(row.end_time ? { endTime: hhmm(row.end_time) } : {}),
  name: row.visitor_name, phone: formatPhone(row.phone), children: row.children, adults: row.adults, type: row.reservation_type,
  ...(row.party_room ? { partyRoom: row.party_room } : {}), status: row.status,
});
const byVisit = (a: Reservation, b: Reservation) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`);

/** 공개 달력용: 연락처를 빼고 이름 마지막 글자를 가립니다. */
export function toPublic(item: Reservation): Reservation {
  const letters = Array.from(item.name.trim());
  return { ...item, name: letters.length ? `${letters.slice(0, -1).join("")}*` : "", phone: "" };
}

async function readLocal(): Promise<Reservation[]> {
  if (process.env.NODE_ENV === "production") throw new Error("운영 환경에서는 Supabase 연결이 필요합니다.");
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}
async function writeLocal(list: Reservation[]) {
  await mkdir(directory, { recursive: true });
  const temporary = `${path}.${randomUUID()}.tmp`;
  await writeFile(temporary, JSON.stringify(list, null, 2), { mode: 0o600 });
  await rename(temporary, path);
}
function locked<T>(work: () => Promise<T>) {
  const operation = queue.then(work);
  queue = operation.catch(() => {});
  return operation;
}

/** from(포함) 이후 방문 예약. 취소 건 포함 여부는 includeCancelled. */
export async function listReservations(from: string, includeCancelled: boolean): Promise<Reservation[]> {
  if (!hasSupabase()) {
    await queue;
    return (await readLocal()).filter((item) => item.date >= from && (includeCancelled || item.status !== "cancelled")).sort(byVisit);
  }
  let query = getSupabase()
    .from("reservations")
    .select("id, visit_date, visit_time, end_time, visitor_name, phone, children, adults, reservation_type, party_room, status")
    .gte("visit_date", from)
    .order("visit_date")
    .order("visit_time")
    .limit(5000);
  if (!includeCancelled) query = query.neq("status", "cancelled");
  const { data, error } = await query;
  if (error) throw new Error("예약을 불러오지 못했습니다. Supabase에 schema.sql 적용 여부를 확인해 주세요.");
  return (data as Row[]).map(fromRow);
}

/** 손님 예약 접수. 같은 requestId로 두 번 보내도 한 건만 저장됩니다. */
export async function createReservation(item: Reservation, requestId: string, consent: boolean): Promise<string> {
  if (!consent) throw new ReservationRejected("개인정보 수집 및 이용 동의가 필요합니다.");
  if (hasSupabase()) {
    const { data, error } = await getSupabase().rpc("book_reservation", {
      p_request_id: requestId, p_date: item.date, p_time: item.time, p_end: item.type === "party" ? item.endTime ?? null : null,
      p_name: item.name, p_phone: item.phone, p_children: item.children, p_adults: item.adults, p_type: item.type,
      p_room: item.type === "party" ? item.partyRoom ?? null : null, p_consent: consent,
    });
    // book_reservation이 올리는 23514/P0001 오류는 손님에게 보여 줄 한국어 문구입니다.
    if (error && (error.code === "23514" || error.code === "P0001")) throw new ReservationRejected(error.message);
    if (error) throw new Error("예약을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    return data as string;
  }
  return locked(async () => {
    const list = await readLocal();
    const existing = list.find((saved) => saved.id === requestId);
    if (existing) return existing.id;
    const reservation: Reservation = { ...item, id: requestId, status: "pending" };
    try {
      assertReservationCapacity(list, reservation);
    } catch (error) {
      throw new ReservationRejected(error instanceof Error ? error.message : "예약할 수 없는 시간입니다.");
    }
    await writeLocal([...list, reservation]);
    return reservation.id;
  });
}

/** 관리자 상태 변경(확정·이용 완료·취소). */
export async function setReservationStatus(ids: string[], next: ReservationAction, actorId: string) {
  if (!ids.length) throw new ReservationRejected("처리할 예약을 선택해 주세요.");
  if (hasSupabase()) {
    const db = getSupabase();
    const { data, error } = await db.from("reservations").select("id, status").in("id", ids);
    if (error) throw new Error("예약 상태를 확인하지 못했습니다.");
    const rows = data as { id: string; status: Reservation["status"] }[];
    if (rows.length !== new Set(ids).size || rows.some((row) => !canChangeReservation(row.status, next))) {
      throw new ReservationRejected("예약 상태가 변경되었습니다. 목록을 새로고침한 뒤 다시 시도해 주세요.");
    }
    for (const id of ids) {
      const { error: updateError } = await db.rpc("set_reservation_status", { p_id: id, p_status: next, p_actor: actorId });
      if (updateError) throw new ReservationRejected("일부 예약의 상태를 바꾸지 못했습니다. 목록을 새로고침해 확인해 주세요.");
    }
    return;
  }
  await locked(async () => {
    const list = await readLocal();
    try {
      await writeLocal(changeReservationStatuses(list, ids, next));
    } catch (error) {
      throw new ReservationRejected(error instanceof Error ? error.message : "예약 상태를 바꾸지 못했습니다.");
    }
  });
}

/** 이용 완료 후 방문일로부터 1개월이 지난 예약을 지웁니다. */
export async function pruneCompleted(now = new Date()) {
  if (hasSupabase()) {
    const { error } = await getSupabase().from("reservations").delete().eq("status", "completed").lt("visit_date", completedCutoff(now));
    if (error) throw new Error("지난 예약을 정리하지 못했습니다.");
    return;
  }
  await locked(async () => {
    const list = await readLocal();
    const next = pruneOldCompleted(list, now);
    if (next.length !== list.length) await writeLocal(next);
  });
}
