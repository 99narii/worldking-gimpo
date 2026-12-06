import "server-only";
import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { getSupabase, hasSupabase } from "./supabase";

export const SESSION_COOKIE = "worldking_admin";
export const SESSION_SECONDS = 8 * 60 * 60;
export type AdminRole = "owner" | "manager";
/** role은 쿠키가 아니라 매 요청마다 DB(admin_users.role)에서 다시 읽습니다. 권한을 바꾸면 바로 반영됩니다. */
export type AdminSession = { id: string; username: string; version: string; expires: number; role: AdminRole; displayName: string };
/** 직원 관리·근태 관리(급여·계좌·연락처)는 owner 계정만 볼 수 있습니다. */
export const canManageStaff = (session: AdminSession | null) => session?.role === "owner";
/** 근태 관리(출퇴근 기록)는 매니저도 볼 수 있습니다. 급여·계좌 등 돈 정보는 owner만. */
export const canViewAttendance = (session: AdminSession | null) => session?.role === "owner" || session?.role === "manager";
function secret() {
  const value = process.env.WORLDKING_SESSION_SECRET;
  if (!value || value.length < 32) throw new Error("관리자 세션 설정이 필요합니다.");
  return value;
}
function sign(value: string) { return createHmac("sha256", secret()).update(value).digest("base64url"); }
function equal(a: string, b: string) {
  const first = Buffer.from(a); const second = Buffer.from(b);
  return first.length === second.length && timingSafeEqual(first, second);
}
export function localAuthConfigured() { return Boolean(process.env.WORLDKING_ADMIN_ID && process.env.WORLDKING_ADMIN_PASSWORD_HASH && process.env.WORLDKING_SESSION_SECRET); }
export function authConfigured() { return Boolean(process.env.WORLDKING_SESSION_SECRET && (hasSupabase() || localAuthConfigured())); }
function localVersion() { return createHash("sha256").update(process.env.WORLDKING_ADMIN_PASSWORD_HASH ?? "").digest("hex"); }
export async function authenticateAdmin(username: string, password: string): Promise<Omit<AdminSession, "expires" | "role" | "displayName"> | null> {
  if (hasSupabase()) {
    const { data, error } = await getSupabase().rpc("authenticate_admin", { p_username: username, p_password: password });
    if (error) throw new Error("관리자 계정 정보를 확인할 수 없습니다. Supabase 설정과 SQL 적용 여부를 확인해 주세요.");
    const account = data?.[0];
    return account ? { id: account.id, username: account.username, version: account.session_version } : null;
  }
  if (!localAuthConfigured()) throw new Error("먼저 scripts/setup-admin.mjs로 관리자 계정을 설정해 주세요.");
  const [algorithm, salt, expected] = process.env.WORLDKING_ADMIN_PASSWORD_HASH!.split("$");
  if (algorithm !== "scrypt" || !salt || !expected) throw new Error("관리자 비밀번호 설정 형식이 올바르지 않습니다.");
  const actual = scryptSync(password, salt, 64).toString("hex");
  if (!equal(actual, expected) || !equal(username, process.env.WORLDKING_ADMIN_ID!)) return null;
  return { id: "local-admin", username, version: localVersion() };
}
export async function createAdminSession(account: Omit<AdminSession, "expires" | "role" | "displayName">) {
  const payload = Buffer.from(JSON.stringify({ ...account, expires: Math.floor(Date.now() / 1000) + SESSION_SECONDS, nonce: randomBytes(12).toString("hex") })).toString("base64url");
  (await cookies()).set(SESSION_COOKIE, `${payload}.${sign(payload)}`, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: SESSION_SECONDS });
}
export async function getAdminSession(): Promise<AdminSession | null> {
  await connection(); // 만료 확인(Date.now)을 요청 시점에 하도록 — 프리렌더 경고 방지
  const value = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!value || value.length > 2048 || !authConfigured()) return null;
  try {
    const [payload, signature, extra] = value.split(".");
    if (!payload || !signature || extra || !equal(sign(payload), signature)) return null;
    const session = JSON.parse(Buffer.from(payload, "base64url").toString()) as AdminSession;
    if (typeof session.expires !== "number" || session.expires <= Math.floor(Date.now() / 1000) || typeof session.username !== "string") return null;
    if (hasSupabase()) {
      // select("*"): 08-admin-roles.sql 적용 전에도 로그인은 되도록 role 컬럼을 직접 지정하지 않습니다(그 전엔 manager 취급).
      const { data, error } = await getSupabase().from("admin_users").select("*").eq("id", session.id).maybeSingle();
      if (error || !data?.enabled || data.session_version !== session.version || data.username !== session.username) return null;
      return { ...session, role: data.role === "owner" ? "owner" : "manager", displayName: data.display_name || data.username };
    }
    if (session.id !== "local-admin" || !equal(session.version, localVersion()) || session.username !== process.env.WORLDKING_ADMIN_ID) return null;
    return { ...session, role: "owner", displayName: session.username };
  } catch { return null; }
}
export async function clearAdminSession() { (await cookies()).set(SESSION_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 0 }); }
export function sameOrigin(request: Request) { return request.headers.get("origin") === new URL(request.url).origin; }
export const noStore = { "Cache-Control": "no-store" };

// Local fallback only; Supabase login also has durable account lockout in SQL.
const attempts = new Map<string, { count: number; until: number }>();
export function loginAllowed(request: Request) {
  const key = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const now = Date.now();
  for (const [id, item] of attempts) if (item.until <= now) attempts.delete(id);
  const item = attempts.get(key) ?? { count: 0, until: now + 15 * 60 * 1000 };
  if (item.count >= 10) return false;
  if (attempts.size >= 10000 && !attempts.has(key)) return false;
  item.count += 1; attempts.set(key, item); return true;
}
