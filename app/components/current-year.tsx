"use client";
import { useSyncExternalStore } from "react";

const noop = () => () => {};
/**
 * 올해 연도. 페이지를 미리 만들 때(서버)는 고정값을 쓰고, 브라우저에서는 실제 올해로 바뀝니다.
 * (렌더 중 new Date()를 쓰면 미리 만든 시점의 날짜가 굳어 버려서 Next가 빌드를 막습니다.)
 */
export default function CurrentYear({ fallback = 2026 }: { fallback?: number }) {
  const year = useSyncExternalStore(noop, () => new Date().getFullYear(), () => fallback);
  return <>{year}</>;
}
