import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Header, Footer } from "../components/site-shell";
import SpaceGallery from "./space-gallery";
import "./gallery.css";

export const metadata: Metadata = {
  title: "놀이공간",
  description: "김포 구래동 키즈카페 월드킹 김포점의 놀이공간을 사진으로 둘러보세요. 아이들이 마음껏 뛰노는 실내 놀이터와 부모님 휴식 공간, 파티룸까지.",
  alternates: { canonical: "/gallery" },
};

export default function Gallery() {
  return <>
    <Header />
    <main className="space-gallery-page">
      <div className="container">
        <div className="page-heading">
          <span className="eyebrow">EXPLORE WORLDKING</span>
          <h1>놀고, 쉬고, 함께 웃는 공간</h1>
          <p>아이에게는 커다란 모험, 부모님에게는 여유로운 쉼.<br />우리 가족의 하루가 즐거워지는 월드킹을 둘러보세요.</p>
        </div>
        <p className="gallery-preview-note">이미지를 누르면 더 크게 볼 수 있어요.</p>
        <SpaceGallery />
      </div>
      <section className="gallery-reserve">
        <span className="eyebrow">YOUR NEXT HAPPY MEMORY</span>
        <h2>마음에 드는 공간을 찾으셨나요?</h2>
        <p>이제 우리 가족의 즐거운 하루를 계획해 보세요.</p>
        <Link href="/reservation" className="button button-coral">예약 현황 보러가기 <ArrowUpRight size={18} /></Link>
      </section>
    </main>
    <Footer />
  </>;
}
