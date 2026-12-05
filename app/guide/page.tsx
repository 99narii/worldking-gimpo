import { permanentRedirect } from "next/navigation";

// 이용안내는 '특별한 즐거움' 페이지 상단으로 합쳐졌습니다. 예전 링크·검색 결과는 그쪽으로 보냅니다.
export default function GuidePage() {
  permanentRedirect("/notice#guide");
}
