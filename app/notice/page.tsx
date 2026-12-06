import type { Metadata } from "next";
import { Suspense } from "react";
import { Header, Footer } from "../components/site-shell";
import VisitGuide from "../components/visit-guide";
import ComfortSection from "../components/comfort-section";
import NoticeContent from "./notice-content";

export const metadata: Metadata = {
  title: "이용 요금 · 이벤트",
  description: "김포 키즈카페 월드킹 김포점 이용 요금(어린이 1시간·2시간·종일권, 파티룸·미니룸), 이용 안내와 이벤트·새 소식을 확인하세요.",
  alternates: { canonical: "/notice" },
};

export default function Notice() {
  return (
    <>
      <Header />
      <main className="subpage">
        {/* 화면에는 보이지 않는 페이지 제목(스크린리더·검색용) */}
        <h1 className="sr-only">월드킹의 특별한 즐거움</h1>
        <ComfortSection />
        <div className="container special-body">
          <VisitGuide />
          <Suspense fallback={<div className="public-empty">소식을 불러오고 있어요…</div>}>
            <NoticeContent />
          </Suspense>
        </div>
      </main>
      <Footer />
    </>
  );
}
