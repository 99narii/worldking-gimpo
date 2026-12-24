import type { Metadata } from "next";
import { Suspense } from "react";
import ScheduleApp from "./schedule-app";
import "./schedule.css";

export const metadata: Metadata = {
  title: { absolute: "월드킹 김포점 스케쥴" },
  description: "생년월일 6자리로 로그인해 내 근무 일정과 예상 급여, 급여명세서를 확인하세요.",
  robots: { index: false, follow: false },
  // 카카오톡·문자로 링크를 보낼 때 미리보기 제목
  openGraph: { type: "website", locale: "ko_KR", siteName: "월드킹 김포점", title: "월드킹 김포점 스케쥴", description: "생년월일 6자리로 로그인해 내 근무 일정과 예상 급여, 급여명세서를 확인하세요.", url: "/schedule" },
  twitter: { card: "summary_large_image", title: "월드킹 김포점 스케쥴", description: "생년월일 6자리로 로그인해 내 근무 일정과 예상 급여, 급여명세서를 확인하세요." },
};

// 오늘 날짜 기준으로 그리는 화면이라 미리 만들지 않고 접속할 때 그립니다(Suspense 안에서).
export default function SchedulePage() {
  return (
    <Suspense fallback={<main className="schedule-page" aria-busy="true" />}>
      <ScheduleApp />
    </Suspense>
  );
}
