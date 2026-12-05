import { getAdminSession, noStore } from "../../../lib/server/admin-auth";
export async function GET() {
  const session = await getAdminSession();
  return Response.json(session ? { authenticated: true, username: session.username } : { authenticated: false }, { status: session ? 200 : 401, headers: noStore });
}
