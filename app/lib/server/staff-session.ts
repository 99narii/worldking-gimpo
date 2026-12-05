import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { Staff } from "../staff";
import { getStaff } from "./staff-repository";

// Staff schedule login (birth date). Read-only access to the person's own schedule; never phone/account data.
const COOKIE = "worldking_staff";
const SESSION_SECONDS = 12 * 60 * 60;
type Payload = { id: string; v: string; expires: number; nonce: string };

function secret() {
  const value = process.env.WORLDKING_SESSION_SECRET;
  if (!value || value.length < 32) throw new Error("세션 설정이 필요합니다. 관리자에게 문의해 주세요.");
  return value;
}
const sign = (value: string) => createHmac("sha256", secret()).update(`staff:${value}`).digest("base64url");
const equal = (a: string, b: string) => {
  const first = Buffer.from(a);
  const second = Buffer.from(b);
  return first.length === second.length && timingSafeEqual(first, second);
};
/** Changing the birth date in 직원 관리 signs the person out. */
const version = (person: Staff) => createHash("sha256").update(`${person.id}:${person.birthDate}`).digest("base64url").slice(0, 16);

function today() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
/** Current staff, or people who left within the last two months (so they can check their final pay). */
export function canViewSchedule(person: Staff) {
  if (person.birthDate.length !== 6) return false;
  if (person.leaveDate) {
    const limit = new Date(`${person.leaveDate}T00:00:00Z`);
    limit.setUTCDate(limit.getUTCDate() + 62);
    return today() <= limit.toISOString().slice(0, 10);
  }
  return person.active;
}

// Failed attempts per client, 8 per 15 minutes. Successful logins do not count.
const failures = new Map<string, { count: number; until: number }>();
const clientKey = (request: Request) => request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
export function staffLoginBlocked(request: Request) {
  const now = Date.now();
  for (const [key, item] of failures) if (item.until <= now) failures.delete(key);
  return (failures.get(clientKey(request))?.count ?? 0) >= 8 || failures.size >= 10000;
}
export function recordStaffLoginFailure(request: Request) {
  const key = clientKey(request);
  const item = failures.get(key) ?? { count: 0, until: Date.now() + 15 * 60 * 1000 };
  item.count += 1;
  failures.set(key, item);
}

export async function createStaffSession(person: Staff) {
  const payload: Payload = { id: person.id, v: version(person), expires: Math.floor(Date.now() / 1000) + SESSION_SECONDS, nonce: randomBytes(8).toString("hex") };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  (await cookies()).set(COOKIE, `${encoded}.${sign(encoded)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
}

export async function getStaffSession(): Promise<Staff | null> {
  const value = (await cookies()).get(COOKIE)?.value;
  if (!value || value.length > 1024) return null;
  try {
    const [encoded, signature, extra] = value.split(".");
    if (!encoded || !signature || extra || !equal(sign(encoded), signature)) return null;
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString()) as Payload;
    if (typeof payload.expires !== "number" || payload.expires <= Math.floor(Date.now() / 1000)) return null;
    const person = (await getStaff()).find((item) => item.id === payload.id);
    if (!person || !canViewSchedule(person) || !equal(version(person), String(payload.v))) return null;
    return person;
  } catch {
    return null;
  }
}

export async function clearStaffSession() {
  (await cookies()).set(COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 0 });
}
