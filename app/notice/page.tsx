import type { Metadata } from "next";
import { Suspense } from "react";
import { Header, Footer } from "../components/site-shell";
import VisitGuide from "../components/visit-guide";
import ComfortSection from "../components/comfort-section";
import NoticeContent from "./notice-content";

export const metadata: Metadata = {
  title: "특별한 즐거움",
  description: "월드킹 김포점 이용 요금과 이용 안내, 이벤트와 새로운 소식을 한곳에서 확인하세요.",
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
