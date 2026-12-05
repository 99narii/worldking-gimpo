import { noStore, sameOrigin } from "../../../lib/server/admin-auth";
import { clearStaffSession } from "../../../lib/server/staff-session";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "허용되지 않은 요청입니다." }, { status: 403, headers: noStore });
  await clearStaffSession();
  return Response.json({ ok: true }, { headers: noStore });
}
