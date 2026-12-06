import Link from "next/link";
import { ArrowRight, CarFront, Clock3, PartyPopper, UsersRound } from "lucide-react";
import { STORE_INFO } from "../lib/site-info";

/** 홈 소개: 어떤 곳인지·어디 있는지 한눈에. (검색엔진도 이 글로 "김포 구래동 키즈카페"임을 알아봅니다) */
export default function HomeIntro() {
  return (
    <section className="home-intro container" aria-labelledby="home-intro-heading">
      <span className="eyebrow">GIMPO KIDS CAFE</span>
      <h2 id="home-intro-heading">김포 구래동 키즈카페, 월드킹 김포점</h2>
      <p>
        김포 한강신도시 구래동에 있는 실내 놀이터예요. 아이들은 마음껏 뛰어놀고, 부모님은 편하게 쉬어 가세요.{" "}
        <br />
        생일파티는 파티룸·미니룸으로, 어린이집·유치원 방문은 단체 예약으로 준비할 수 있어요.
      </p>
      <ul className="home-intro-facts">
        <li>
          <Clock3 size={18} aria-hidden="true" /> 매일 {STORE_INFO.hours.open} - {STORE_INFO.hours.close} · 연중무휴
        </li>
        <li>
          <PartyPopper size={18} aria-hidden="true" /> 파티룸 · 미니룸
        </li>
        <li>
          <UsersRound size={18} aria-hidden="true" /> 단체 예약
        </li>
        <li>
          <CarFront size={18} aria-hidden="true" /> 지하주차장
        </li>
      </ul>
      <p className="home-intro-nearby">
        고양·일산, 파주, 인천 검단, 부천에서도 찾아오기 좋아요.{" "}
        <Link href="/location">
          오시는 길 <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </p>
    </section>
  );
}
