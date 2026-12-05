import type { Metadata } from "next";
import ScrollRestoration from "./components/scroll-restoration";
import "./globals.css";
import "./components/hero.css";
import "./components/simple-hero.css";
import "./components/content.css";
import "./components/cotton-candy.css";

export const metadata: Metadata = {
  title: { default: "월드킹 | 아이의 세상이 더 커지는 곳", template: "%s | 월드킹" },
  description: "행복한 놀이터 월드킹. 신나는 놀이공간, 특별한 파티룸, 부모님을 위한 휴식까지. 우리 아이와 특별한 하루를 만나보세요.",
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="ko" data-scroll-behavior="smooth"><body><ScrollRestoration />{children}</body></html>;
}
