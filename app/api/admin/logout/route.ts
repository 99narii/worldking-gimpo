import { clearAdminSession, noStore, sameOrigin } from "../../../lib/server/admin-auth";
export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "허용되지 않은 요청입니다." }, { status: 403, headers: noStore });
  await clearAdminSession();
  return Response.json({ ok: true }, { headers: noStore });
}
