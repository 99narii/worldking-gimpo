import "./reservation.css";
import { Suspense } from "react";
import type { Metadata } from "next";
import { Header, Footer } from "../components/site-shell";
import ReservationCalendar from "./reservation-calendar";
export const metadata: Metadata = {
  title: { absolute: "월드킹 김포점 예약 캘린더" },
  description: "월드킹 김포점 단체 예약과 파티룸 예약. 김포 키즈카페 생일파티, 어린이집·유치원 단체 방문 예약 현황을 확인하고 바로 신청하세요.",
  alternates: { canonical: "/reservation" },
  // 카카오톡·문자로 링크를 보낼 때 미리보기 제목
  openGraph: { type: "website", locale: "ko_KR", siteName: "월드킹 김포점", title: "월드킹 김포점 예약 캘린더", description: "예약 현황을 확인하고 단체·파티룸 예약을 바로 신청하세요.", url: "/reservation" },
  twitter: { card: "summary_large_image", title: "월드킹 김포점 예약 캘린더", description: "예약 현황을 확인하고 단체·파티룸 예약을 바로 신청하세요." },
};
export default function ReservationPage(){return <><Header/><main className="container subpage"><div className="page-heading"><span className="eyebrow">LET’S MAKE A HAPPY DAY</span><h1>월드킹 김포점 예약 현황</h1><p>날짜를 눌러 예약 내역을 확인하고,<br/>즐거운 하루를 예약해 보세요.</p></div><Suspense fallback={<div className="booking-panel" role="status">예약 달력을 준비하고 있어요…</div>}><ReservationCalendar/></Suspense></main><Footer/></>}
