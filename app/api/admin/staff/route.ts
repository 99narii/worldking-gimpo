import { canManageStaff, getAdminSession, noStore, sameOrigin } from "../../../lib/server/admin-auth";
import { getStaff, saveStaff, StaffConflict } from "../../../lib/server/staff-repository";
import { hasSupabase } from "../../../lib/server/supabase";
import { validateStaff } from "../../../lib/staff";

const mode = () => (hasSupabase() ? "supabase" : "local");
const forbidden = () => Response.json({ error: "직원·근태 정보는 대표 계정만 볼 수 있어요." }, { status: 403, headers: noStore });
const fail = (error: unknown, fallback: string, status = 503) =>
  Response.json({ error: error instanceof Error ? error.message : fallback }, { status, headers: noStore });

export async function GET() {
  const session = await getAdminSession();
  if (!session) return Response.json({ error: "로그인이 필요합니다." }, { status: 401, headers: noStore });
  if (!canManageStaff(session)) return forbidden();
  try {
    return Response.json({ staff: await getStaff(), mode: mode() }, { headers: noStore });
  } catch (error) {
    return fail(error, "직원 정보를 불러오지 못했습니다.");
  }
}

export async function PUT(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "허용되지 않은 요청입니다." }, { status: 403, headers: noStore });
  const session = await getAdminSession();
  if (!session) return Response.json({ error: "로그인이 필요합니다." }, { status: 401, headers: noStore });
  if (!canManageStaff(session)) return forbidden();
  if (Number(request.headers.get("content-length")) > 16384) return Response.json({ error: "요청이 너무 큽니다." }, { status: 413, headers: noStore });
  let input;
  try {
    input = validateStaff(await request.json());
  } catch (error) {
    return fail(error, "입력값을 확인해 주세요.", 400);
  }
  try {
    const id = await saveStaff(input, session.id);
    return Response.json({ id, staff: await getStaff(), mode: mode() }, { headers: noStore });
  } catch (error) {
    return fail(error, "직원 정보를 저장하지 못했습니다.", error instanceof StaffConflict ? 409 : 400);
  }
}
