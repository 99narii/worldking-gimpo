import type { MetadataRoute } from "next";
import { SITE_URL } from "./lib/seo";

// 손님용 페이지만 검색에 노출하고, 관리자·직원·API 주소는 막습니다.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/schedule", "/contract", "/api/"] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
