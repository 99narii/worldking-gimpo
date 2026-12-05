import { authenticateAdmin, createAdminSession, loginAllowed, noStore, sameOrigin } from "../../../lib/server/admin-auth";
export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "허용되지 않은 요청입니다." }, { status: 403, headers: noStore });
  if (!loginAllowed(request)) return Response.json({ error: "로그인 시도가 많습니다. 15분 후 다시 시도해 주세요." }, { status: 429, headers: noStore });
  if (Number(request.headers.get("content-length")) > 4096) return Response.json({ error: "요청이 너무 큽니다." }, { status: 413 });
  let body;
  try { body = await request.json(); } catch { return Response.json({ error: "입력 형식을 확인해 주세요." }, { status: 400 }); }
  if (typeof body?.username !== "string" || typeof body?.password !== "string" || !/^[a-zA-Z0-9_.-]{3,40}$/.test(body.username) || body.password.length < 1 || body.password.length > 72) return Response.json({ error: "아이디 또는 비밀번호를 확인해 주세요." }, { status: 400, headers: noStore });
  try {
    const account = await authenticateAdmin(body.username, body.password);
    if (!account) return Response.json({ error: "아이디 또는 비밀번호를 확인해 주세요." }, { status: 401, headers: noStore });
    await createAdminSession(account);
    return Response.json({ ok: true }, { headers: noStore });
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "로그인 설정을 확인해 주세요." }, { status: 503, headers: noStore }); }
}
