import { canManageStaff, getAdminSession, noStore } from "../../../lib/server/admin-auth";
import { getSupabase, hasSupabase } from "../../../lib/server/supabase";

const fail = (message: string, status: number) => Response.json({ error: message }, { status, headers: noStore });
const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** 화면의 종류 → 기록 표 이름 */
const TYPES: Record<string, string[]> = {
  sales: ["daily_sales"],
  attendance: ["attendance_days"],
  reservations: ["reservations"],
  staff: ["staff"],
  payroll: ["payslips"],
  content: ["notices", "events", "popups"],
};
const PAGE = 100;

export type AuditEntry = {
  id: number;
  table: string;
  recordId: string;
  operation: "INSERT" | "UPDATE" | "DELETE";
  actor: string;
  at: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
};

/** 변경 기록 (대표 계정만) GET ?type=sales|attendance|reservations|staff|payroll|content&from=YYYY-MM-DD&to=YYYY-MM-DD&before=<id> */
export async function GET(request: Request) {
  const session = await getAdminSession();
  if (!session) return fail("로그인이 필요합니다.", 401);
  if (!canManageStaff(session)) return fail("변경 기록은 대표 계정만 볼 수 있어요.", 403);
  if (!hasSupabase()) return Response.json({ entries: [], more: false, note: "Supabase 연결 후 기록됩니다." }, { headers: noStore });
  const params = new URL(request.url).searchParams;
  const type = params.get("type") ?? "";
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const before = Number(params.get("before"));
  if ((type && !TYPES[type]) || (from && !DATE.test(from)) || (to && !DATE.test(to))) return fail("조회 조건을 확인해 주세요.", 400);

  const db = getSupabase();
  let query = db
    .from("audit_logs")
    .select("id, table_name, record_id, operation, actor_id, before_data, after_data, created_at")
    .in("table_name", type ? TYPES[type] : Object.values(TYPES).flat())
    .order("id", { ascending: false })
    .limit(PAGE + 1);
  // 날짜는 한국 시간 기준 하루 단위
  if (from) query = query.gte("created_at", `${from}T00:00:00+09:00`);
  if (to) query = query.lte("created_at", `${to}T23:59:59.999+09:00`);
  if (Number.isSafeInteger(before) && before > 0) query = query.lt("id", before);
  const [{ data, error }, admins] = await Promise.all([query, db.from("admin_users").select("id, display_name, username")]);
  if (error || admins.error) return fail("변경 기록을 불러오지 못했습니다. Supabase에 schema.sql 적용 여부를 확인해 주세요.", 503);
  const names = new Map((admins.data ?? []).map((admin) => [admin.id as string, (admin.display_name as string) || (admin.username as string)]));
  const rows = data ?? [];
  const entries: AuditEntry[] = rows.slice(0, PAGE).map((row) => ({
    id: row.id,
    table: row.table_name,
    recordId: row.record_id,
    operation: row.operation,
    // 손님 예약 접수처럼 관리자가 아닌 변경은 "손님/시스템"
    actor: row.actor_id ? (names.get(row.actor_id) ?? "삭제된 계정") : "손님 · 시스템",
    at: row.created_at,
    before: row.before_data,
    after: row.after_data,
  }));
  return Response.json({ entries, more: rows.length > PAGE }, { headers: noStore });
}
