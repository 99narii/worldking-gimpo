import { getAdminSession, noStore, sameOrigin } from "../../../lib/server/admin-auth";
import { getSales, saveSale, SalesConflict } from "../../../lib/server/sales-repository";
import { hasSupabase } from "../../../lib/server/supabase";
import { validateSale } from "../../../lib/sales";
export async function GET() {
  if (!await getAdminSession()) return Response.json({ error: "로그인이 필요합니다." }, { status: 401, headers: noStore });
  try { return Response.json({ sales: await getSales(), mode: hasSupabase() ? "supabase" : "local" }, { headers: noStore }); }
  catch (error) { return Response.json({ error: error instanceof Error ? error.message : "매출을 불러오지 못했습니다." }, { status: 503, headers: noStore }); }
}
export async function PUT(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "허용되지 않은 요청입니다." }, { status: 403, headers: noStore });
  const session = await getAdminSession();
  if (!session) return Response.json({ error: "로그인이 필요합니다." }, { status: 401, headers: noStore });
  if (Number(request.headers.get("content-length")) > 8192) return Response.json({ error: "요청이 너무 큽니다." }, { status: 413 });
  let input;
  try { input = validateSale(await request.json()); }
  catch (error) { return Response.json({ error: error instanceof Error ? error.message : "입력값을 확인해 주세요." }, { status: 400, headers: noStore }); }
  try { await saveSale(input, session.id); return Response.json({ sales: await getSales(), mode: hasSupabase() ? "supabase" : "local" }, { headers: noStore }); }
  catch (error) { return Response.json({ error: error instanceof Error ? error.message : "매출을 저장하지 못했습니다." }, { status: error instanceof SalesConflict ? 409 : 503, headers: noStore }); }
}
