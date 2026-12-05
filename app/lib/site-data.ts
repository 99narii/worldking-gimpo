export type GalleryImage = { id: string; src: string; title: string; description: string; position?: string };
export type GallerySection = { id: string; title: string; english: string; description: string; enabled: boolean; images: GalleryImage[] };
export type HeroContent = { title: string; description: string; image: string; video: string; buttonLabel: string };
export type NewsItem = { id: string; title: string; body: string; pinned: boolean; enabled: boolean; date: string };
export type EventItem = { id: string; title: string; image: string; body: string; enabled: boolean; start: string; end: string };
export type PopupItem = { id: string; title: string; image: string; body: string; enabled: boolean; start: string; end: string; link: string };
export type Reservation = { id: string; date: string; time: string; name: string; phone: string; children: number; adults: number; partyRoom?: string; type: "visit" | "group" | "party"; status: "pending" | "confirmed" | "completed" | "cancelled" };
export type SiteData = { spaces: GallerySection[]; hero: HeroContent; news: NewsItem[]; events: EventItem[]; popups: PopupItem[]; reservations: Reservation[] };
export const partyRooms = ["파티룸 A", "파티룸 B"] as const;
export const reservationTypes = { visit: "방문 예약", group: "단체 예약", party: "파티룸 예약" };
export const reservationStatuses = { pending: "예약 신청", confirmed: "예약 확정", completed: "이용 완료", cancelled: "취소" };
export function localDate(date = new Date()) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`; }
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

export const defaultSite: SiteData = {
  spaces: initialSpaces.map((section) => ({ ...section, enabled: true, images: section.images.map((photo, index) => ({ ...photo, id: `${section.id}-${index}` })) })),
  hero: { title: "아이의 세상이\n더 커지는 곳.", description: "마음껏 뛰어놀고, 상상하고, 웃을 수 있도록.\n행복한 하루, 월드킹 김포점에서 만나요.", image: "/hero-playground.svg", video: "", buttonLabel: "우리 아이 놀러가기" },
  news: [
    { id: "welcome", title: "월드킹에 오신 것을 환영합니다!", body: "아이의 세상이 더 커지는 곳, 월드킹에 오신 것을 환영합니다.\n행복한 하루, 놀이공간과 파티룸, 가족을 위한 휴식 공간을 만나 보세요.", pinned: true, enabled: true, date: "2026-10-08" },
    { id: "booking-guide", title: "단체 · 파티룸 예약 안내", body: "원하는 날짜와 시간, 인원을 선택해 예약을 신청해 보세요.", pinned: false, enabled: true, date: "2026-10-08" },
  ],
  events: [
    { id: "event-welcome", title: "월드킹에서 만나요", image: "/gallery/play.svg", body: "더 큰 웃음과 새로운 모험이 기다리는 곳. 월드킹의 시작을 함께해 주세요.", enabled: true, start: "", end: "" },
    { id: "event-party", title: "오늘의 주인공은 우리 아이", image: "/gallery/party.svg", body: "특별한 날을 위한 파티룸을 둘러보세요. 자세한 운영 안내는 추후 공개됩니다.", enabled: true, start: "", end: "" },
    { id: "event-cafe", title: "부모님도 쉬어 가세요", image: "/gallery/cafe.svg", body: "아이도 부모님도 즐거운 하루. 카페와 라운지에서 여유를 만나 보세요.", enabled: true, start: "", end: "" },
    { id: "event-together", title: "함께라서 더 즐거운 하루", image: "/gallery/play.svg", body: "친구들과 함께하는 신나는 놀이 시간. 단체 방문도 예약 화면에서 확인해 보세요.", enabled: true, start: "", end: "" },
  ],
  popups: [{ id: "popup-welcome", title: "월드킹에 오신 걸 환영해요!", image: "/gallery/play.svg", body: "우리 가족의 특별한 하루를 월드킹에서 만나 보세요.", enabled: false, start: "", end: "", link: "/reservation" }],
  reservations: [],
};

export function initialData(): SiteData {
  const data = structuredClone(defaultSite);
  const today = localDate();
  data.reservations = [
    { id: "demo-r1", date: today, time: "10:00", name: "김하늘", phone: "010-0000-0000", children: 2, adults: 2, type: "visit", status: "pending" },
    { id: "demo-r2", date: today, time: "11:00", name: "이서준", phone: "010-0000-0000", children: 8, adults: 5, type: "party", status: "confirmed" },
    { id: "demo-r3", date: today, time: "13:00", name: "박지우", phone: "010-0000-0000", children: 12, adults: 3, type: "group", status: "pending" },
    { id: "demo-r4", date: today, time: "14:00", name: "정다은", phone: "010-0000-0000", children: 2, adults: 1, type: "visit", status: "completed" },
  ];
  return data;
}
