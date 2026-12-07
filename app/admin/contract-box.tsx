"use client";
import { useCallback, useEffect, useState } from "react";
import { Copy, Download, Eye, FileSignature, Link2, RotateCcw, XCircle } from "lucide-react";

type Overview = {
  link: { createdAt: string; expiresAt: string; state: "active" | "used" | "revoked" | "locked" | "expired" | "outdated" } | null;
  contracts: { id: string; signedAt: string; viewUrl: string; downloadUrl: string; matchesCurrent: boolean }[];
  needsRenewal: boolean;
  problems: string[];
};
const when = (iso: string) => new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
const linkText: Record<string, string> = { active: "서명 대기 중", used: "제출 완료", revoked: "취소됨", locked: "본인 확인 실패로 잠김", expired: "기간 만료", outdated: "근무 조건이 바뀌어 무효" };

/** 직원 상세의 전자 근로계약서 칸 (대표 전용). dirty면 저장 후에 링크를 만들게 합니다. */
export default function ContractBox({ staffId, staffName, dirty }: { staffId: string; staffName: string; dirty: boolean }) {
  const [overview, setOverview] = useState<{ staffId: string; data: Overview | null; error: string }>({ staffId: "", data: null, error: "" });
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [nonce, setNonce] = useState(0);
  const loading = overview.staffId !== `${staffId}:${nonce}`;
  const data = loading ? null : overview.data;

  const fetchOverview = useCallback(async () => {
    const response = await fetch(`/api/admin/contracts?staffId=${encodeURIComponent(staffId)}`, { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    return result as Overview;
  }, [staffId]);

  useEffect(() => {
    let active = true;
    const key = `${staffId}:${nonce}`;
    fetchOverview()
      .then((result) => active && setOverview({ staffId: key, data: result, error: "" }))
      .catch((problem) => active && setOverview({ staffId: key, data: null, error: problem instanceof Error ? problem.message : "불러오지 못했어요." }));
    return () => {
      active = false;
    };
  }, [staffId, nonce, fetchOverview]);

  async function issue() {
    setBusy(true);
    setMessage("");
    setLink("");
    const response = await fetch("/api/admin/contracts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ staffId }) });
    const result = await response.json();
    setBusy(false);
    if (!response.ok) return setMessage(result.error);
    setLink(result.url);
    try {
      await navigator.clipboard.writeText(result.url);
      setMessage("링크를 만들어 복사했어요. 카카오톡 등으로 보내 주세요. (7일 동안, 한 번만 사용 가능)");
    } catch {
      setMessage("링크를 만들었어요. 아래 주소를 복사해 보내 주세요.");
    }
    setNonce((value) => value + 1);
  }
  async function revoke() {
    if (!window.confirm("보낸 서명 링크를 취소할까요? 취소하면 그 링크로는 서명할 수 없어요.")) return;
    setBusy(true);
    const response = await fetch("/api/admin/contracts", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ staffId }) });
    setBusy(false);
    setLink("");
    setMessage(response.ok ? "링크를 취소했어요." : "취소하지 못했어요.");
    setNonce((value) => value + 1);
  }

  const latest = data?.contracts[0];
  const status = !data ? "" : latest && !data.needsRenewal ? "done" : latest ? "renew" : data.link?.state === "active" ? "waiting" : "none";
  return (
    <div className="contract-box">
      <div className="contract-box-head">
        <FileSignature size={18} />
        <strong>전자 근로계약서</strong>
        {status === "done" && <span className="contract-state done">작성 완료 · {when(latest!.signedAt)}</span>}
        {status === "renew" && <span className="contract-state warn">근무 조건 변경됨 · 재계약 필요</span>}
        {status === "waiting" && <span className="contract-state wait">서명 대기 중 · {when(data!.link!.expiresAt)}까지</span>}
        {status === "none" && <span className="contract-state">미작성</span>}
      </div>

      {loading && <p className="admin-hint">불러오는 중…</p>}
      {overview.error && !loading && <p className="admin-error">{overview.error}</p>}
      {data && data.link && data.link.state !== "active" && data.link.state !== "used" && <p className="admin-hint">최근 링크: {linkText[data.link.state]}</p>}
      {data && data.problems.length > 0 && (
        <ul className="contract-problems">
          {data.problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      )}

      <div className="contract-box-actions">
        <button type="button" className="admin-primary" disabled={busy || loading || dirty || !!data?.problems.length} onClick={() => void issue()} title={dirty ? "직원 정보를 먼저 저장해 주세요" : undefined}>
          {status === "done" || status === "renew" ? <RotateCcw size={15} /> : <Link2 size={15} />}
          {status === "waiting" ? "새 링크 만들기" : status === "done" || status === "renew" ? "재계약 링크 만들기" : "서명 링크 만들기"}
        </button>
        {status === "waiting" && (
          <button type="button" className="admin-secondary" disabled={busy} onClick={() => void revoke()}>
            <XCircle size={15} /> 링크 취소
          </button>
        )}
      </div>
      {dirty && <p className="admin-hint">바뀐 근무 조건을 저장한 뒤에 링크를 만들 수 있어요.</p>}
      {message && <p className="admin-hint contract-box-message">{message}</p>}
      {link && (
        <div className="contract-link">
          <input readOnly value={link} onFocus={(event) => event.currentTarget.select()} aria-label="서명 링크" />
          <button type="button" className="admin-secondary" onClick={() => void navigator.clipboard.writeText(link).then(() => setMessage("복사했어요."))}>
            <Copy size={15} /> 복사
          </button>
        </div>
      )}

      {data && data.contracts.length > 0 && (
        <ul className="contract-history">
          {data.contracts.map((item, index) => (
            <li key={item.id}>
              <span>
                {when(item.signedAt)} 서명{index === 0 ? " (최신)" : ""}
                {!item.matchesCurrent && <em> · 현재 조건과 다름</em>}
              </span>
              <a href={item.viewUrl} target="_blank" rel="noopener noreferrer">
                <Eye size={15} /> 보기
              </a>
              <a href={item.downloadUrl}>
                <Download size={15} /> 저장
              </a>
            </li>
          ))}
        </ul>
      )}
      <p className="admin-hint">
        {staffName ? `${staffName}님이 ` : ""}링크를 열어 이름·연락처로 본인 확인 후 서명하면 생년월일·계좌·주소가 자동으로 들어가고 &quot;근로계약서 작성 완료&quot;로 바뀌어요. 계약서 이미지는 비공개로 보관돼요.
      </p>
    </div>
  );
}
