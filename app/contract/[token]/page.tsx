import type { Metadata } from "next";
import { Suspense } from "react";
import ContractApp from "../contract-app";
import "../contract.css";

export const metadata: Metadata = { title: "전자 근로계약서", robots: { index: false, follow: false } };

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
