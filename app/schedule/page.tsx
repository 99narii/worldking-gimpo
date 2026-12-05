import type { Metadata } from "next";
import ScheduleApp from "./schedule-app";
import "./schedule.css";

export const metadata: Metadata = { title: "내 근무 일정", robots: { index: false, follow: false } };

export default function SchedulePage() {
  return <ScheduleApp />;
}
