import type { MetadataRoute } from "next";
import { SITE_URL } from "./lib/seo";

// 검색엔진에 알려 줄 페이지 목록 (네이버 서치어드바이저·구글 서치콘솔에 /sitemap.xml 로 제출)
export default function sitemap(): MetadataRoute.Sitemap {
  const pages: { path: string; priority: number; changeFrequency: "daily" | "weekly" | "monthly" }[] = [
    { path: "/", priority: 1, changeFrequency: "weekly" },
    { path: "/gallery", priority: 0.8, changeFrequency: "monthly" },
    { path: "/notice", priority: 0.8, changeFrequency: "weekly" },
    { path: "/reservation", priority: 0.7, changeFrequency: "daily" },
    { path: "/location", priority: 0.7, changeFrequency: "monthly" },
  ];
  return pages.map(({ path, priority, changeFrequency }) => ({ url: `${SITE_URL}${path}`, changeFrequency, priority }));
}
