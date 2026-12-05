"use client";

import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import Playground from "./playground";

function FerrisWheel() {
  return (
    <svg
      className="ferris-wheel"
      viewBox="0 0 240 280"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <filter id="ferris-shadow">
          <feDropShadow dx="0" dy="10" stdDeviation="8" floodColor="#437969" floodOpacity="0.15"/>
        </filter>
        <linearGradient id="gondola-shine" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.3"/>
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0"/>
        </linearGradient>
      </defs>

      {/* 그림자가 있는 메인 그룹 */}
      <g filter="url(#ferris-shadow)">
        {/* 지지대 - 더 튼튼해 보이게 */}
        <path d="M120 185 L95 260 L145 260 Z" fill="#b89970" />
        <path d="M120 185 L100 255 L140 255 Z" fill="#d8b98e" />
        {/* 지지대 볼트 */}
        <circle cx="105" cy="245" r="3" fill="#9e8565" />
        <circle cx="135" cy="245" r="3" fill="#9e8565" />
        {/* 베이스 */}
        <rect x="85" y="255" width="70" height="12" rx="6" fill="#e9be84" />
        <rect x="88" y="258" width="64" height="6" rx="3" fill="#f7da9f" />

        {/* 대관람차 바퀴 (회전할 부분) */}
        <g className="ferris-wheel-rotation">
          {/* 외부 장식 링 */}
          <circle cx="120" cy="120" r="92" fill="none" stroke="#93cbb4" strokeWidth="2" strokeDasharray="8 4" />

          {/* 메인 원 - 외곽 */}
          <circle cx="120" cy="120" r="85" fill="none" stroke="#8cc5b7" strokeWidth="6" />
          <circle cx="120" cy="120" r="88" fill="none" stroke="#bee2c7" strokeWidth="3" />

          {/* 스포크 (8개) - 더 디테일하게 */}
          <line x1="120" y1="120" x2="120" y2="35" stroke="#93cbb4" strokeWidth="5" />
          <line x1="120" y1="120" x2="180" y2="60" stroke="#93cbb4" strokeWidth="5" />
          <line x1="120" y1="120" x2="205" y2="120" stroke="#93cbb4" strokeWidth="5" />
          <line x1="120" y1="120" x2="180" y2="180" stroke="#93cbb4" strokeWidth="5" />
          <line x1="120" y1="120" x2="120" y2="205" stroke="#93cbb4" strokeWidth="5" />
          <line x1="120" y1="120" x2="60" y2="180" stroke="#93cbb4" strokeWidth="5" />
          <line x1="120" y1="120" x2="35" y2="120" stroke="#93cbb4" strokeWidth="5" />
          <line x1="120" y1="120" x2="60" y2="60" stroke="#93cbb4" strokeWidth="5" />

          {/* 스포크 하이라이트 */}
          <line x1="120" y1="120" x2="120" y2="35" stroke="#d4f0e3" strokeWidth="2" opacity="0.6" />
          <line x1="120" y1="120" x2="205" y2="120" stroke="#d4f0e3" strokeWidth="2" opacity="0.6" />

          {/* 곤돌라들 (8개) - 더 크고 디테일하게 */}
          {/* 상단 - 노랑 */}
          <g>
            <rect x="108" y="20" width="24" height="30" rx="4" fill="#f4bf59" stroke="#f2a43e" strokeWidth="2.5" />
            <rect x="108" y="20" width="24" height="30" rx="4" fill="url(#gondola-shine)" />
            <rect x="112" y="25" width="7" height="8" rx="1" fill="#fff" opacity="0.4" />
            <rect x="121" y="25" width="7" height="8" rx="1" fill="#fff" opacity="0.4" />
            <line x1="114" y1="45" x2="126" y2="45" stroke="#f2a43e" strokeWidth="2" strokeLinecap="round" />
          </g>

          {/* 우상단 - 민트 */}
          <g>
            <rect x="172" y="52" width="24" height="30" rx="4" fill="#8cc5b7" stroke="#77aa80" strokeWidth="2.5" />
            <rect x="172" y="52" width="24" height="30" rx="4" fill="url(#gondola-shine)" />
            <rect x="176" y="57" width="7" height="8" rx="1" fill="#fff" opacity="0.4" />
            <rect x="185" y="57" width="7" height="8" rx="1" fill="#fff" opacity="0.4" />
            <line x1="178" y1="77" x2="190" y2="77" stroke="#77aa80" strokeWidth="2" strokeLinecap="round" />
          </g>

          {/* 우측 - 베이지 */}
          <g>
            <rect x="197" y="108" width="24" height="30" rx="4" fill="#f7e5bd" stroke="#f8dfb1" strokeWidth="2.5" />
            <rect x="197" y="108" width="24" height="30" rx="4" fill="url(#gondola-shine)" />
            <rect x="201" y="113" width="7" height="8" rx="1" fill="#fff" opacity="0.3" />
            <rect x="210" y="113" width="7" height="8" rx="1" fill="#fff" opacity="0.3" />
            <line x1="203" y1="133" x2="215" y2="133" stroke="#e9d4a6" strokeWidth="2" strokeLinecap="round" />
          </g>

          {/* 우하단 - 핑크/오렌지 */}
          <g>
            <rect x="172" y="172" width="24" height="30" rx="4" fill="#eb907e" stroke="#ed806c" strokeWidth="2.5" />
            <rect x="172" y="172" width="24" height="30" rx="4" fill="url(#gondola-shine)" />
            <rect x="176" y="177" width="7" height="8" rx="1" fill="#fff" opacity="0.4" />
            <rect x="185" y="177" width="7" height="8" rx="1" fill="#fff" opacity="0.4" />
            <line x1="178" y1="197" x2="190" y2="197" stroke="#ed806c" strokeWidth="2" strokeLinecap="round" />
          </g>

          {/* 하단 - 하늘색 */}
          <g>
            <rect x="108" y="197" width="24" height="30" rx="4" fill="#aed1db" stroke="#a5cbd8" strokeWidth="2.5" />
            <rect x="108" y="197" width="24" height="30" rx="4" fill="url(#gondola-shine)" />
            <rect x="112" y="202" width="7" height="8" rx="1" fill="#fff" opacity="0.4" />
            <rect x="121" y="202" width="7" height="8" rx="1" fill="#fff" opacity="0.4" />
            <line x1="114" y1="222" x2="126" y2="222" stroke="#a5cbd8" strokeWidth="2" strokeLinecap="round" />
          </g>

          {/* 좌하단 - 베이지/오렌지 */}
          <g>
            <rect x="44" y="172" width="24" height="30" rx="4" fill="#ffdeb2" stroke="#ecaa86" strokeWidth="2.5" />
            <rect x="44" y="172" width="24" height="30" rx="4" fill="url(#gondola-shine)" />
            <rect x="48" y="177" width="7" height="8" rx="1" fill="#fff" opacity="0.3" />
            <rect x="57" y="177" width="7" height="8" rx="1" fill="#fff" opacity="0.3" />
            <line x1="50" y1="197" x2="62" y2="197" stroke="#ecaa86" strokeWidth="2" strokeLinecap="round" />
          </g>

          {/* 좌측 - 산호색 */}
          <g>
            <rect x="19" y="108" width="24" height="30" rx="4" fill="#f17f6b" stroke="#f3968d" strokeWidth="2.5" />
            <rect x="19" y="108" width="24" height="30" rx="4" fill="url(#gondola-shine)" />
            <rect x="23" y="113" width="7" height="8" rx="1" fill="#fff" opacity="0.4" />
            <rect x="32" y="113" width="7" height="8" rx="1" fill="#fff" opacity="0.4" />
            <line x1="25" y1="133" x2="37" y2="133" stroke="#f3968d" strokeWidth="2" strokeLinecap="round" />
          </g>

          {/* 좌상단 - 연두 */}
          <g>
            <rect x="44" y="52" width="24" height="30" rx="4" fill="#9ac799" stroke="#78ad87" strokeWidth="2.5" />
            <rect x="44" y="52" width="24" height="30" rx="4" fill="url(#gondola-shine)" />
            <rect x="48" y="57" width="7" height="8" rx="1" fill="#fff" opacity="0.4" />
            <rect x="57" y="57" width="7" height="8" rx="1" fill="#fff" opacity="0.4" />
            <line x1="50" y1="77" x2="62" y2="77" stroke="#78ad87" strokeWidth="2" strokeLinecap="round" />
          </g>
        </g>

        {/* 중심 허브 - 더 디테일하게 */}
        <circle cx="120" cy="120" r="16" fill="#eb907e" />
        <circle cx="120" cy="120" r="20" fill="none" stroke="#f2a43e" strokeWidth="4" />
        <circle cx="120" cy="120" r="12" fill="#f4bf59" />
        <circle cx="120" cy="120" r="8" fill="#ffe19a" />
        {/* 볼트 디테일 */}
        <circle cx="120" cy="102" r="2.5" fill="#d89845" />
        <circle cx="138" cy="120" r="2.5" fill="#d89845" />
        <circle cx="120" cy="138" r="2.5" fill="#d89845" />
        <circle cx="102" cy="120" r="2.5" fill="#d89845" />
      </g>
    </svg>
  );
}

export default function SimpleHero() {
  const line1 = "아이의 세상이";
  const line2 = "더 커지는 곳";

  return (
    <section className="simple-hero">
      {/* 배경 움직이는 큰 도형들 */}
      <div className="hero-bg-shapes">
        <div className="bg-shape shape-1"></div>
        <div className="bg-shape shape-2"></div>
        <div className="bg-shape shape-3"></div>
        <div className="bg-shape shape-4"></div>
        <div className="bg-shape shape-5"></div>
      </div>

      {/* 좌측 상단 대관람차 */}
      <div className="ferris-wheel-container">
        <FerrisWheel />
      </div>

      <div className="container simple-hero-inner">
        <div className="simple-hero-content">
          <h1>
            {line1.split('').map((char, i) => (
              <span
                key={i}
                className="char"
                style={{ animationDelay: `${i * 0.05}s` }}
              >
                {char === ' ' ? '\u00A0' : char}
              </span>
            ))}
            <br />
            {line2.split('').map((char, i) => (
              <span
                key={`line2-${i}`}
                className="char"
                style={{ animationDelay: `${(line1.length + i) * 0.05}s` }}
              >
                {char === ' ' ? '\u00A0' : char}
              </span>
            ))}
            <span className="title-spark">✳</span>
          </h1>
          <p>
            마음껏 뛰어놀고, 상상하고, 웃을 수 있도록.<br />
            행복한 하루, 월드킹 김포점에서 만나요.
          </p>
          <div className="simple-hero-buttons">
            <Link href="/gallery" className="button button-primary">
              <Sparkles size={22} />
              놀이공간 둘러보기
            </Link>
            <Link href="/reservation" className="button button-secondary">
              예약하기
              <ArrowRight size={22} />
            </Link>
          </div>
        </div>
        <div className="simple-hero-visual">
          <Playground variant="hero" />
          <div className="floating-elements">
            <span className="float-balloon float-1">🎈</span>
            <span className="float-balloon float-2">✨</span>
            <span className="float-balloon float-3">⭐</span>
            <span className="float-balloon float-4">🎪</span>
          </div>
        </div>
      </div>
    </section>
  );
}
