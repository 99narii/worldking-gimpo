import type { Metadata } from "next";
import { Suspense } from "react";
import ContractApp from "../contract-app";
import "../contract.css";

export const metadata: Metadata = {
  title: { absolute: "월드킹 김포점 근로계약서" },
  description: "근로계약서 내용을 확인하고 전자 서명해 주세요.",
  robots: { index: false, follow: false },
  // 카카오톡·문자로 링크를 보낼 때 미리보기 제목
  openGraph: { type: "website", locale: "ko_KR", siteName: "월드킹 김포점", title: "월드킹 김포점 근로계약서", description: "근로계약서 내용을 확인하고 전자 서명해 주세요.", url: "/contract" },
  twitter: { card: "summary_large_image", title: "월드킹 김포점 근로계약서", description: "근로계약서 내용을 확인하고 전자 서명해 주세요." },
};

// 링크 값은 요청마다 다른 런타임 데이터라 Suspense 안에서 읽습니다.
type Params = Promise<{ token: string }>;
export default function ContractPage(props: { params: Params }) {
  return (
    <Suspense fallback={<main className="contract-page" aria-busy="true" />}>
      <ContractToken params={props.params} />
    </Suspense>
  );
}
async function ContractToken({ params }: { params: Params }) {
  const { token } = await params;
  return <ContractApp token={token} />;
}
