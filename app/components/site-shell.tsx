"use client";
import Link from "next/link";
import CurrentYear from "./current-year";
import { STORE_INFO } from "../lib/site-info";
import SnsLinks from "./sns-links";
import { useEffect, useState } from "react";
import { ArrowUpRight, CalendarDays, Crown, Menu, X } from "lucide-react";

export function Header() {
  const [open, setOpen] = useState(false);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    let lastY = Math.max(0, window.scrollY);
    let frame = 0;
    const update = () => {
      frame = 0;
      const currentY = Math.max(0, window.scrollY);
      if (currentY > lastY) setOpen(false);
      if (currentY <= 60) {
        setCompact(false);
        lastY = currentY;
      } else if (Math.abs(currentY - lastY) >= 10) {
        setCompact(currentY > lastY);
        lastY = currentY;
      }
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    // Keep the correct size when a browser restores a scrolled page.
    frame = requestAnimationFrame(() => {
      frame = 0;
      setCompact(window.scrollY > 60);
    });
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);
  return <><div className={`site-header${compact ? " is-compact" : ""}`}><div className="announcement"><span>아이의 하루가 특별해지는 곳</span><span className="announcement-dot">✦</span>행복한 놀이터, 월드킹</div><header className="header"><Link href="/" className="brand" aria-label="월드킹 홈"><Crown size={31} fill="currentColor" strokeWidth={1.6}/><span>WORLD<span className="brand-coral">KING</span><span className="brand-branch">김포점</span></span></Link><nav className={open ? "navigation is-open" : "navigation"} aria-label="주 메뉴"><Link href="/gallery" onClick={()=>setOpen(false)}>놀이공간</Link><Link href="/notice" onClick={()=>setOpen(false)}>특별한 즐거움</Link><Link href="/location" onClick={()=>setOpen(false)}>오시는 길</Link></nav><Link href="/reservation" className="button header-book"><CalendarDays size={17}/> 예약하기<ArrowUpRight size={16}/></Link><button className="menu-toggle" onClick={()=>setOpen(!open)} aria-label={open ? "메뉴 닫기" : "메뉴 열기"} aria-expanded={open}>{open ? <X/> : <Menu/>}</button></header></div><div className="header-spacer" aria-hidden="true"/></>;
}
export function Footer(){return <footer className="footer"><div className="container footer-inner"><Link href="/" className="brand"><Crown size={27} fill="currentColor"/><span>WORLD<span className="brand-coral">KING</span><span className="brand-branch">김포점</span></span></Link><address className="footer-address"><strong>{STORE_INFO.name}</strong><span>{STORE_INFO.address}</span><span>대표 {STORE_INFO.representative}</span><span>사업자등록번호 {STORE_INFO.businessNumber}</span><span>개인정보관리책임자 {STORE_INFO.privacyOfficer}</span><span>전화 <a href={`tel:${STORE_INFO.phone}`}>{STORE_INFO.phone}</a></span><span>영업시간 {STORE_INFO.hours.open}–{STORE_INFO.hours.close} (입장마감 {STORE_INFO.hours.lastEntry})</span></address><SnsLinks className="sns-links footer-sns"/></div><p className="container footer-copyright">© <CurrentYear /> {STORE_INFO.name}. All rights reserved.</p></footer>}
