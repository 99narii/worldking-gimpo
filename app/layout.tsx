import type { Metadata } from "next";
import { Suspense } from "react";
import ScrollRestoration from "./components/scroll-restoration";
import { SITE_DESCRIPTION, SITE_KEYWORDS, SITE_TITLE, SITE_URL } from "./lib/seo";
import "./globals.css";
import "./components/hero.css";
import "./components/simple-hero.css";
import "./components/content.css";
import "./components/cotton-candy.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_TITLE, template: "%s | 월드킹 김포점" },
  description: SITE_DESCRIPTION,
  keywords: SITE_KEYWORDS,
  applicationName: "월드킹 김포점",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "ko_KR",
    siteName: "월드킹 김포점",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: "/",
  },
  twitter: { card: "summary_large_image", title: SITE_TITLE, description: SITE_DESCRIPTION },
  robots: { index: true, follow: true },
  // 네이버 서치어드바이저·구글 서치콘솔 소유 확인 값(Vercel 환경변수로 넣으면 자동으로 붙습니다)
  verification: {
    ...(process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : {}),
    ...(process.env.NAVER_SITE_VERIFICATION ? { other: { "naver-site-verification": process.env.NAVER_SITE_VERIFICATION } } : {}),
  },
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="ko" data-scroll-behavior="smooth"><body>{/* 주소(URL)를 읽는 부분이라 Suspense 안에 둡니다(동적 주소 페이지 미리 만들기 오류 방지) */}<Suspense fallback={null}><ScrollRestoration /></Suspense>{children}</body></html>;
}
