import { canManageStaff, getAdminSession, noStore, sameOrigin } from "../../../lib/server/admin-auth";
import { deletePayslip, PayrollError, payrollMonth, payslipsOf, savePayslip, savePayslipDrafts } from "../../../lib/server/payroll-repository";
import { defaultPayDate, isMonth, validatePayslipInput } from "../../../lib/payslip";

// 급여(명세서) — 대표 계정만. 금액이 오가는 화면이라 매니저는 막습니다.
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: noStore });
const fail = (error: unknown, fallback: string) =>
  reply({ error: error instanceof Error ? error.message : fallback }, error instanceof PayrollError ? error.status : 503);
async function owner(request?: Request) {
  if (request && !sameOrigin(request)) return { error: reply({ error: "허용되지 않은 요청입니다." }, 403) };
  const session = await getAdminSession();
  if (!session) return { error: reply({ error: "로그인이 필요합니다." }, 401) };
  if (!canManageStaff(session)) return { error: reply({ error: "급여는 대표 계정만 볼 수 있어요." }, 403) };
  return { session };
}
async function body(request: Request) {
  if (Number(request.headers.get("content-length")) > 65536) throw new PayrollError("요청이 너무 큽니다.", 413);
  try {
    return (await request.json()) as Record<string, unknown>;
  } catch {
    throw new PayrollError("입력값을 확인해 주세요.");
  }
}

/** GET ?month=YYYY-MM → 그 달 직원별 초안·명세서 / GET ?staffId= → 그 직원의 명세서 목록 */
export async function GET(request: Request) {
  const auth = await owner();
  if (auth.error) return auth.error;
  const params = new URL(request.url).searchParams;
  try {
    const staffId = params.get("staffId");
    if (staffId) return reply({ payslips: await payslipsOf(staffId) });
    const month = params.get("month") ?? "";
    if (!isMonth(month)) return reply({ error: "월을 확인해 주세요." }, 400);
    return reply({ month, defaultPayDate: defaultPayDate(month), rows: await payrollMonth(month) });
  } catch (error) {
    return fail(error, "급여를 불러오지 못했어요.");
  }
}

/** PUT 명세서 한 장 저장(지급 완료) */
export async function PUT(request: Request) {
  const auth = await owner(request);
  if (auth.error) return auth.error;
  try {
    await savePayslip(validatePayslipInput(await body(request)), auth.session.id);
    return reply({ ok: true });
  } catch (error) {
    return fail(error, "명세서를 저장하지 못했어요.");
  }
}

/** POST { month, payDate, staffIds } 계산값 그대로 한 번에 지급 완료 */
export async function POST(request: Request) {
  const auth = await owner(request);
  if (auth.error) return auth.error;
  try {
    const input = await body(request);
    const month = String(input.month ?? "");
    const payDate = String(input.payDate ?? "");
    const staffIds = Array.isArray(input.staffIds) ? input.staffIds.filter((id): id is string => typeof id === "string").slice(0, 200) : [];
    if (!isMonth(month) || !/^\d{4}-\d{2}-\d{2}$/.test(payDate) || !staffIds.length) return reply({ error: "입력값을 확인해 주세요." }, 400);
    return reply({ saved: await savePayslipDrafts(month, payDate, staffIds, auth.session.id) });
  } catch (error) {
    return fail(error, "명세서를 저장하지 못했어요.");
  }
}

/** DELETE { id, expectedRevision } 지급 취소 */
export async function DELETE(request: Request) {
  const auth = await owner(request);
  if (auth.error) return auth.error;
  try {
    const input = await body(request);
    const id = String(input.id ?? "");
    const revision = Number(input.expectedRevision);
    if (!/^[0-9a-f-]{36}$/i.test(id) || !Number.isSafeInteger(revision)) return reply({ error: "입력값을 확인해 주세요." }, 400);
    await deletePayslip(id, revision, auth.session.id);
    return reply({ ok: true });
  } catch (error) {
    return fail(error, "지급을 취소하지 못했어요.");
  }
}
