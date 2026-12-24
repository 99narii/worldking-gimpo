import { NAVER_MAP_URL, STORE_INFO } from "./site-info";

/**
 * 사이트 기본 주소. 도메인을 연결하면 Vercel 환경변수 NEXT_PUBLIC_SITE_URL=https://도메인 을 넣으세요.
 * 없으면 Vercel의 기본 배포 주소(VERCEL_PROJECT_PRODUCTION_URL)를 씁니다.
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")
).replace(/\/$/, "");

/** 찾아오시는 주변 지역 (화면 문구·구조화 데이터에 함께 씁니다) */
export const NEARBY_AREAS = ["김포 한강신도시", "구래동", "고양", "일산", "파주", "인천 검단", "부천"];

export const SITE_TITLE = "월드킹 김포점 | 김포 구래동 키즈카페";
export const SITE_DESCRIPTION =
  "김포 구래동 키즈카페 월드킹 김포점. 넓은 실내 놀이공간과 파티룸·미니룸, 단체 예약까지. 김포 한강신도시는 물론 고양·일산·파주·인천·부천에서도 찾아오기 좋은 실내 놀이터예요.";

export const SITE_KEYWORDS = [
  "월드킹", "월드킹 김포점", "김포 월드킹", "김포 키즈카페", "구래동 키즈카페", "한강신도시 키즈카페", "김포 실내 놀이터",
  "김포 파티룸", "키즈카페 파티룸", "키즈카페 단체 예약", "생일파티 키즈카페",
  "고양 키즈카페", "일산 키즈카페", "파주 키즈카페", "인천 키즈카페", "검단 키즈카페", "부천 키즈카페",
];

/** 검색엔진용 매장 정보(schema.org LocalBusiness). 지도·검색 결과에 영업시간·주소가 잘 잡히게 합니다. */
export function localBusinessJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": ["LocalBusiness", "EntertainmentBusiness"],
    "@id": `${SITE_URL}/#store`,
    name: STORE_INFO.name,
    alternateName: ["월드킹 김포점", "월드킹 김포", "김포 월드킹", "월드킹 키즈카페"],
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    telephone: STORE_INFO.phone,
    image: `${SITE_URL}/hero-playground.svg`,
    priceRange: "₩₩",
    address: {
      "@type": "PostalAddress",
      streetAddress: STORE_INFO.address.replace(/^경기도 김포시\s*/, ""),
      addressLocality: "김포시",
      addressRegion: "경기도",
      addressCountry: "KR",
    },
    hasMap: NAVER_MAP_URL,
    geo: { "@type": "GeoCoordinates", latitude: STORE_INFO.location.lat, longitude: STORE_INFO.location.lng },
    openingHoursSpecification: [
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
        opens: STORE_INFO.hours.open,
        closes: STORE_INFO.hours.close,
      },
    ],
    areaServed: ["김포시", "고양시", "파주시", "인천광역시", "부천시"].map((name) => ({ "@type": "City", name })),
    sameAs: [STORE_INFO.sns.instagram, STORE_INFO.sns.youtube],
  };
}

/** JSON-LD를 <script>에 안전하게 넣기 위한 문자열(< 를 이스케이프해 스크립트 삽입 방지) */
export function jsonLdString(data: unknown) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
