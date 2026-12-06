import { jsonLdString, localBusinessJsonLd } from "../lib/seo";

/** 검색엔진용 매장 정보(schema.org). 화면에는 보이지 않습니다. */
export default function StoreJsonLd() {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(localBusinessJsonLd()) }} />;
}
