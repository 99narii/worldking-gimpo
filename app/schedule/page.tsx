import type { Metadata } from "next";
import { Suspense } from "react";
import ScheduleApp from "./schedule-app";
import "./schedule.css";

export const metadata: Metadata = { title: "내 근무 일정", robots: { index: false, follow: false } };

// 오늘 날짜 기준으로 그리는 화면이라 미리 만들지 않고 접속할 때 그립니다(Suspense 안에서).
export default function SchedulePage() {
  return (
    <Suspense fallback={<main className="schedule-page" aria-busy="true" />}>
      <ScheduleApp />
    </Suspense>
  );
}
