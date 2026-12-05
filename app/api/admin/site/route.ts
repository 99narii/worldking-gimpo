import { getAdminSession, noStore, sameOrigin } from "../../../lib/server/admin-auth";
import { ContentConflict, getContent, saveContent, validateContent } from "../../../lib/server/content-repository";
import { listReservations, pruneCompleted } from "../../../lib/server/reservation-repository";

const fail = (message: string, status: number) => Response.json({ error: message }, { status, headers: noStore });

/** 관리자 화면용: 콘텐츠 + 전체 예약(연락처 포함). 열 때마다 1개월 지난 이용 완료 예약을 정리합니다. */
export async function GET() {
  if (!(await getAdminSession())) return fail("로그인이 필요합니다.", 401);
  try {
    await pruneCompleted();
    const [{ content, revision }, reservations] = await Promise.all([getContent(), listReservations("2000-01-01", true)]);
    return Response.json({ content, revision, reservations }, { headers: noStore });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "관리 데이터를 불러오지 못했습니다.", 503);
  }
}

/** 콘텐츠 저장 { content, expectedRevision } → { revision } */
export async function PUT(request: Request) {
  if (!sameOrigin(request)) return fail("허용되지 않은 요청입니다.", 403);
  const session = await getAdminSession();
  if (!session) return fail("로그인이 필요합니다.", 401);
  // Supabase 없이 개발할 때는 사진이 data: 주소로 들어 있어 커질 수 있습니다.
  if (Number(request.headers.get("content-length")) > 30 * 1024 * 1024) return fail("요청이 너무 큽니다.", 413);
  let content;
  let expectedRevision: number;
  try {
    const body = await request.json();
    content = validateContent(body.content);
    expectedRevision = Number(body.expectedRevision);
    if (!Number.isInteger(expectedRevision) || expectedRevision < 0) throw new Error("요청 형식이 올바르지 않습니다.");
  } catch (error) {
    return fail(error instanceof Error ? error.message : "요청 형식이 올바르지 않습니다.", 400);
  }
  try {
    const revision = await saveContent(content, expectedRevision, session.id);
    return Response.json({ revision }, { headers: noStore });
  } catch (error) {
    if (error instanceof ContentConflict) return fail(error.message, 409);
    return fail(error instanceof Error ? error.message : "저장하지 못했습니다.", 503);
  }
}
