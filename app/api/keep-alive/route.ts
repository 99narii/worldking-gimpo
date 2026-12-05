import { connection } from "next/server";
import { noStore } from "../../lib/server/admin-auth";
import { getSupabase, hasSupabase } from "../../lib/server/supabase";

/**
 * Supabase 무료 플랜은 일정 기간 요청이 없으면 프로젝트를 일시 중지합니다.
 * Vercel Cron(vercel.json)이 하루 두 번 이 주소를 불러 가벼운 조회를 한 번 보냅니다.
 * Vercel은 CRON_SECRET 환경변수를 "Authorization: Bearer ..." 로 붙여 보내므로, 그 값이 맞을 때만 실행합니다.
 */
export async function GET(request: Request) {
  await connection();
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "허용되지 않은 요청입니다." }, { status: 401, headers: noStore });
  }
  if (!hasSupabase()) return Response.json({ ok: true, supabase: false }, { headers: noStore });
  const { error } = await getSupabase().from("content_revision").select("revision").limit(1);
  if (error) return Response.json({ ok: false }, { status: 503, headers: noStore });
  return Response.json({ ok: true, at: new Date().toISOString() }, { headers: noStore });
}
