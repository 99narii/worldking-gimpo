import type { Metadata } from "next";
import { ArrowUpRight, CarFront, MoveUpRight, Phone } from "lucide-react";
import { Header, Footer } from "../components/site-shell";
import LocationMap from "../components/location-map";
import StoreJsonLd from "../components/json-ld";
import { InstagramIcon, YoutubeIcon } from "../components/sns-links";
import { NAVER_MAP_URL, STORE_ADDRESS, STORE_INFO, STORE_NAME } from "../lib/site-info";

export const metadata: Metadata = {
  title: "오시는 길",
  description: "월드킹 김포점은 김포 한강신도시 구래동에 있어요. 고양·일산·파주·인천 검단·부천에서도 찾아오기 좋은 키즈카페. 주차와 전화·인스타그램·유튜브 연락처 안내.",
  alternates: { canonical: "/location" },
};


export default function LocationPage() {
  return (
    <>
      <Header />
      <main>
        <StoreJsonLd />
        {/* 위치 */}
        <section id="location" className="location-section container">
          <div>
            <span className="eyebrow">SEE YOU AT WORLDKING</span>
            <h1 className="location-title">즐거움이 있는 곳에서 만나요!</h1>
            <p>
              {STORE_NAME}
              <br />
              {STORE_ADDRESS}
            </p>
            {STORE_INFO.addressDetail && <p className="location-detail">{STORE_INFO.addressDetail}</p>}
            <p className="location-nearby">김포 한강신도시 구래동 · 고양·일산, 파주, 인천 검단, 부천에서도 찾아오기 좋아요.</p>
            <a href={NAVER_MAP_URL} target="_blank" rel="noopener noreferrer" className="button location-map-link">
              네이버 지도에서 보기
              <ArrowUpRight size={18} />
            </a>
            <div className="location-tags">
              <span>
                <CarFront size={16} /> 지하주차장
              </span>
              <span>
                <MoveUpRight size={16} /> 엘리베이터
              </span>
            </div>
          </div>
          <LocationMap />
        </section>

        {/* 연락하기 */}
        <section className="contact-section container" aria-labelledby="contact-heading">
          <div className="contact-heading">
            <span className="eyebrow">SAY HELLO</span>
            <h2 id="contact-heading">
              궁금한 건 언제든 물어봐 주세요 <span aria-hidden="true">💌</span>
            </h2>
            <p>전화 한 통, 메시지 하나도 반갑게 기다릴게요.</p>
          </div>
          <div className="contact-cards">
            <a className="contact-card phone" href={`tel:${STORE_INFO.phone}`}>
              <span className="contact-icon">
                <Phone size={28} strokeWidth={2.2} />
              </span>
              <span className="contact-label">전화 문의</span>
              <strong>{STORE_INFO.phone}</strong>
              <small>
                매일 {STORE_INFO.hours.open} - {STORE_INFO.hours.close}
              </small>
              <span className="contact-cta">
                전화 걸기 <ArrowUpRight size={16} />
              </span>
            </a>
            <a className="contact-card instagram" href={STORE_INFO.sns.instagram} target="_blank" rel="noopener noreferrer">
              <span className="contact-icon">
                <InstagramIcon size={28} />
              </span>
              <span className="contact-label">인스타그램</span>
              <strong>@worldking_gimpo</strong>
              <small>새 소식과 이벤트를 가장 먼저</small>
              <span className="contact-cta">
                팔로우하기 <ArrowUpRight size={16} />
              </span>
            </a>
            <a className="contact-card youtube" href={STORE_INFO.sns.youtube} target="_blank" rel="noopener noreferrer">
              <span className="contact-icon">
                <YoutubeIcon size={30} />
              </span>
              <span className="contact-label">유튜브</span>
              <strong>월드킹김포</strong>
              <small>신나는 놀이 영상 구경하기</small>
              <span className="contact-cta">
                구독하기 <ArrowUpRight size={16} />
              </span>
            </a>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
