import { connection } from "next/server";
import { noStore } from "../../lib/server/admin-auth";
import { getContent } from "../../lib/server/content-repository";
import { listReservations, toPublic } from "../../lib/server/reservation-repository";
import { inPeriod, localDate } from "../../lib/site-data";

/** 손님 화면용: 콘텐츠 + 예약 현황(연락처 제외, 이름 마지막 글자 가림, 취소 제외). */
export async function GET() {
  await connection();
  const now = new Date();
  // 예약 달력은 지난달부터 볼 수 있으므로 지난달 1일부터 보냅니다.
  const from = localDate(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  try {
    const [{ content, revision }, reservations] = await Promise.all([getContent(), listReservations(from, false)]);
    // 손님에게는 공개 중인 항목만 보냅니다(숨김·기간 지난 이벤트/팝업 제외).
    const today = localDate(now);
    const visible = {
      news: content.news.filter((item) => item.enabled),
      events: content.events.filter((item) => inPeriod(item, today)),
      popups: content.popups.filter((item) => inPeriod(item, today)),
    };
    return Response.json({ content: visible, revision, reservations: reservations.map(toPublic) }, { headers: noStore });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "정보를 불러오지 못했습니다." }, { status: 503, headers: noStore });
  }
}
