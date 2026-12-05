import Link from "next/link";
import { ArrowRight, Check, Clock3, PartyPopper, ShieldCheck } from "lucide-react";
import { STORE_INFO } from "../lib/site-info";
import SnsLinks from "./sns-links";

const prices = [
  { label: "어린이 1시간", price: "9,000원" },
  { label: "어린이 2시간", price: "15,000원" },
  { label: "종일권", price: "24,000원" },
  { label: "추가 10분당", price: "1,200원", small: true },
  { label: "보호자 (종일/음료제공)", price: "7,000원" },
  { label: "미니룸 2시간", price: "10,000원" },
  { label: "파티룸 2시간", price: "20,000원" },
];

/** 이용요금(왼쪽) + 이용 안내(오른쪽). 특별한 즐거움 페이지 상단에 쓰입니다. */
export default function VisitGuide() {
  return (
    <section className="visit-guide" id="guide" aria-labelledby="visit-guide-heading">
      <h2 id="visit-guide-heading" className="sr-only">
        이용 안내
      </h2>
      <div className="visit-guide-prices">
        <div className="visit-guide-title">
          <span className="eyebrow">PRICING</span>
          <h3>이용 요금</h3>
        </div>
        <div className="price-table-wrapper">
          <table className="price-table">
            <thead>
              <tr>
                <th>구분</th>
                <th>요금</th>
              </tr>
            </thead>
            <tbody>
              {prices.map((item) => (
                <tr key={item.label} className={item.small ? "small-row" : undefined}>
                  <td>{item.label}</td>
                  <td className="price-cell">{item.price}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="visit-guide-notice">
        <div className="visit-guide-title">
          <span className="eyebrow">NOTICE</span>
          <h3>함께 확인해 주세요</h3>
        </div>
        <div className="guide-grid">
          <div className="guide-card">
            <div className="guide-card-title">
              <Clock3 size={20} aria-hidden="true" />
              <h3>운영 시간</h3>
            </div>
            <p className="guide-hours">
              매일 {STORE_INFO.hours.open} - {STORE_INFO.hours.close} (마지막 입장 {STORE_INFO.hours.lastEntry})
            </p>
            <div className="guide-meta">
              <SnsLinks />
              <span className="soft-tag">연중무휴</span>
            </div>
          </div>
          <div className="guide-card">
            <div className="guide-card-title">
              <ShieldCheck size={20} aria-hidden="true" />
              <h3>함께 지켜요</h3>
            </div>
            <ul>
              <li>
                <Check size={16} /> 어린이는 보호자와 함께 이용해 주세요.
              </li>
              <li>
                <Check size={16} />
                <span>
                  안전을 위해 <mark className="guide-highlight">미끄럼 방지 양말</mark>을 준비해 주세요. <span className="guide-nowrap">(매장 구매 가능)</span>
                </span>
              </li>
              <li>
                <Check size={16} /> 놀이시설별 이용 수칙을 확인해 주세요.
              </li>
            </ul>
          </div>
          <div className="guide-card reservation-guide">
            <div className="guide-card-title">
              <PartyPopper size={20} aria-hidden="true" />
              <h3>함께라서 더 특별하게</h3>
            </div>
            <p>
              친구들과의 단체 방문부터 생일파티까지!
              <br />
              방문 목적에 맞게 미리 예약해 보세요.
            </p>
            <Link href="/reservation">
              단체 · 파티룸 예약하기 <ArrowRight size={17} />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
