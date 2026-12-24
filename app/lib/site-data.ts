export type GalleryImage = { id: string; src: string; title: string; description: string; position?: string };
export type GallerySection = { id: string; title: string; english: string; description: string; enabled: boolean; images: GalleryImage[] };
export type HeroContent = { title: string; description: string; image: string; video: string; buttonLabel: string };
export type NewsItem = { id: string; title: string; body: string; pinned: boolean; enabled: boolean; date: string };
export type EventItem = { id: string; title: string; image: string; body: string; enabled: boolean; start: string; end: string };
export type PopupItem = { id: string; title: string; image: string; body: string; enabled: boolean; start: string; end: string; link: string };
export type Reservation = { id: string; date: string; time: string; name: string; phone: string; children: number; adults: number; partyRoom?: string; endTime?: string; /** 단체 예약을 전체 대관으로 확정한 경우 */ fullRental?: boolean; type: "visit" | "group" | "party"; status: "pending" | "confirmed" | "completed" | "cancelled" };
/** DB(Supabase)에 저장되는 사이트 데이터. 메인 히어로·놀이공간 사진은 아래 HERO·GALLERY 상수(코드 고정)를 씁니다. */
export type SiteData = { news: NewsItem[]; events: EventItem[]; popups: PopupItem[]; reservations: Reservation[] };
/** 저장될 수 있는 룸 이름(예전 미니룸 예약 포함). */
export const rooms = ["미니룸1", "미니룸2", "미니룸3", "미니룸4", "파티룸"] as const;
/** 손님이 예약할 수 있는 룸: 파티룸 1개. 미니룸은 예약 없이 현장 판매만 합니다. 이용 시간이 겹치면 예약할 수 없습니다. */
export const bookableRooms = ["파티룸"] as const;
export const PARTY_ROOM = bookableRooms[0];
/** 룸 최소 이용 시간(분). 시작을 누르면 이만큼 자동 선택되고, 이보다 짧게는 예약할 수 없습니다. */
export const ROOM_MIN_MINUTES = 120;
export const ROOM_DEFAULT_MINUTES = ROOM_MIN_MINUTES;
/** 예전 데이터("파티룸 A")는 지금의 "파티룸"으로 봅니다. */
export function roomNameOf(room?: string) {
  return room?.startsWith("파티룸") ? "파티룸" : room;
}
export const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export const toTime = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
/** 종료 시간이 없는 예약(단체·예전 룸 예약)은 2시간 이용으로 봅니다. */
export function reservationEnd(item: Pick<Reservation, "time" | "endTime">) {
  return item.endTime ?? toTime(toMinutes(item.time) + ROOM_DEFAULT_MINUTES);
}
/** 화면 표시용: 룸 예약은 "12:00 – 14:00", 단체 예약은 시작 시간만. */
export function timeLabel(item: Pick<Reservation, "time" | "endTime" | "type">) {
  return item.type === "party" ? `${item.time} – ${reservationEnd(item)}` : item.time;
}
export const reservationTypes = { visit: "방문 예약", group: "단체 예약", party: "파티룸 예약" };
export const reservationStatuses = { pending: "예약 신청", confirmed: "예약 확정", completed: "이용 완료", cancelled: "취소" };
export function localDate(date = new Date()) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`; }
/** 이용 완료 예약 보관 기준일: 방문일이 이 날짜보다 이전이면 지웁니다(오늘 12-05 → 11-05). */
export function completedCutoff(now = new Date()) {
  const cutoff = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());
  // 3월 31일의 한 달 전처럼 날짜가 넘치면 그 달 말일로 맞춥니다.
  if (cutoff.getMonth() !== (now.getMonth() + 11) % 12) cutoff.setDate(0);
  return localDate(cutoff);
}
/** 이용 완료 예약은 방문일로부터 1개월이 지나면 지웁니다. */
export function pruneOldCompleted<T extends { status: string; date: string }>(reservations: T[], now = new Date()): T[] {
  const limit = completedCutoff(now);
  return reservations.filter((item) => item.status !== "completed" || item.date >= limit);
}
export function inPeriod(item: { enabled: boolean; start: string; end: string }, today: string) { return item.enabled && (!item.start || item.start <= today) && (!item.end || item.end >= today); }
const initialSpaces = [
  {
    id: "play", title: "놀거리", english: "LET’S PLAY", description: "뛰고, 오르고, 발견하고. 아이의 상상력이 자라는 시간.",
    images: [
      { src: "/gallery/play.svg", title: "커다란 놀이 세상", description: "마음껏 뛰어놀 수 있는 공간" },
      { src: "/gallery/play.svg", title: "신나는 미끄럼틀", description: "오르고 내려오며 만나는 작은 모험", position: "75% 30%" },
      { src: "/gallery/play.svg", title: "알록달록 볼풀", description: "색색의 공 사이에서 펼쳐지는 상상 놀이", position: "20% 100%" },
    ],
  },
  {
    id: "cafe", title: "쉴거리", english: "TAKE A LITTLE BREAK", description: "아이가 신나게 노는 동안, 부모님에게도 편안한 쉼을.",
    images: [
      { src: "/gallery/cafe.svg", title: "카페 & 라운지", description: "아이의 웃음소리와 함께하는 여유 한 잔" },
      { src: "/gallery/cafe.svg", title: "느긋한 휴식 공간", description: "우리 가족이 잠시 쉬어 가는 자리", position: "0% 70%" },
    ],
  },
  {
    id: "party", title: "함께 즐길거리", english: "BETTER TOGETHER", description: "생일도, 친구들과의 만남도. 함께여서 더 특별한 하루.",
    images: [
      { src: "/gallery/party.svg", title: "프라이빗 파티룸", description: "소중한 사람들과 오롯이 함께하는 공간" },
      { src: "/gallery/party.svg", title: "오늘의 주인공", description: "오래 기억할 생일과 기념일의 순간", position: "50% 40%" },
    ],
  },
];

/**
 * 메인 첫 화면(히어로) — 코드 고정. 이미지를 바꾸려면 public/ 폴더에 파일을 넣고 image 경로를 바꾸세요.
 * video에 "/hero.mp4"처럼 넣으면 영상이 재생되고, image는 영상 커버로 쓰입니다.
 */
export const HERO: HeroContent = { title: "아이의 세상이\n더 커지는 곳.", description: "마음껏 뛰어놀고, 상상하고, 웃을 수 있도록.\n행복한 하루, 월드킹 김포점에서 만나요.", image: "/hero-playground.svg", video: "", buttonLabel: "우리 아이 놀러가기" };

/** 놀이공간 페이지 사진 — 코드 고정. public/gallery/ 에 사진을 넣고 src를 바꾸세요. 순서대로 보입니다. */
export const GALLERY: GallerySection[] = initialSpaces.map((section) => ({ ...section, enabled: true, images: section.images.map((photo, index) => ({ ...photo, id: `${section.id}-${index}` })) }));

/** DB에 아직 아무것도 저장하지 않았을 때 보여 줄 기본 소식·이벤트·팝업(관리자에서 저장하면 DB 내용으로 바뀝니다). */
export const defaultSite: SiteData = {
  news: [
    { id: "6f1c2a10-0000-4000-8000-000000000001", title: "월드킹에 오신 것을 환영합니다!", body: "아이의 세상이 더 커지는 곳, 월드킹에 오신 것을 환영합니다.\n행복한 하루, 놀이공간과 파티룸, 가족을 위한 휴식 공간을 만나 보세요.", pinned: true, enabled: true, date: "2026-10-08" },
    { id: "6f1c2a10-0000-4000-8000-000000000002", title: "단체 · 파티룸 예약 안내", body: "원하는 날짜와 시간, 인원을 선택해 예약을 신청해 보세요.", pinned: false, enabled: true, date: "2026-10-08" },
  ],
  events: [
    { id: "6f1c2a10-0000-4000-8000-000000000101", title: "월드킹에서 만나요", image: "/gallery/play.svg", body: "더 큰 웃음과 새로운 모험이 기다리는 곳. 월드킹의 시작을 함께해 주세요.", enabled: true, start: "", end: "" },
    { id: "6f1c2a10-0000-4000-8000-000000000102", title: "오늘의 주인공은 우리 아이", image: "/gallery/party.svg", body: "특별한 날을 위한 파티룸을 둘러보세요. 자세한 운영 안내는 추후 공개됩니다.", enabled: true, start: "", end: "" },
    { id: "6f1c2a10-0000-4000-8000-000000000103", title: "부모님도 쉬어 가세요", image: "/gallery/cafe.svg", body: "아이도 부모님도 즐거운 하루. 카페와 라운지에서 여유를 만나 보세요.", enabled: true, start: "", end: "" },
    { id: "6f1c2a10-0000-4000-8000-000000000104", title: "함께라서 더 즐거운 하루", image: "/gallery/play.svg", body: "친구들과 함께하는 신나는 놀이 시간. 단체 방문도 예약 화면에서 확인해 보세요.", enabled: true, start: "", end: "" },
  ],
  popups: [{ id: "6f1c2a10-0000-4000-8000-000000000201", title: "월드킹에 오신 걸 환영해요!", image: "/gallery/play.svg", body: "우리 가족의 특별한 하루를 월드킹에서 만나 보세요.", enabled: false, start: "", end: "", link: "/reservation" }],
  reservations: [],
};
