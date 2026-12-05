"use client";
import { useEffect, useState } from "react";
import { UploadCloud } from "lucide-react";
import { importBrowserContent, readBrowserContent } from "../lib/site-store";
import type { SiteData } from "../lib/site-data";
import type { RunAction } from "./admin-ui";

/**
 * 예전 버전은 콘텐츠를 이 브라우저에만 저장했습니다.
 * 서버(Supabase)에 아직 저장된 콘텐츠가 없을 때(revision 0) 그 내용을 한 번에 옮길 수 있게 안내합니다.
 */
export default function LegacyImport({ revision, ready, run }: { revision: number; ready: boolean; run: RunAction }) {
  const [legacy, setLegacy] = useState<SiteData>();
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    if (!ready || revision !== 0) return;
    let active = true;
    void readBrowserContent().then((data) => {
      if (active) setLegacy(data);
    });
    return () => {
      active = false;
    };
  }, [ready, revision]);
  if (!legacy || dismissed || revision !== 0) return null;
  return (
    <div className="admin-legacy-import" role="status">
      <UploadCloud size={20} />
      <span>
        <strong>이 브라우저에 예전에 저장한 콘텐츠가 있어요.</strong>
        소식·이벤트·팝업을 서버로 옮기면 모든 기기에서 똑같이 보여요. (예약은 옮기지 않아요)
      </span>
      <button type="button" className="admin-primary" onClick={() => void run(async () => { await importBrowserContent(legacy); setDismissed(true); }, "예전 콘텐츠를 서버로 옮겼습니다.")}>
        서버로 옮기기
      </button>
      <button type="button" className="admin-secondary" onClick={() => setDismissed(true)}>
        닫기
      </button>
    </div>
  );
}
