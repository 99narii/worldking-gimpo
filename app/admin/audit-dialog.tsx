"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { History, RefreshCw, X } from "lucide-react";
import { type AuditCategory, auditCategories, describeAudit } from "../lib/audit-describe";

type Entry = { id: number; table: string; recordId: string; operation: "INSERT" | "UPDATE" | "DELETE"; actor: string; at: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null };

const stamp = (iso: string) =>
  new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));

/** 변경 기록 팝업 (대표 계정 전용 — 서버도 대표만 응답합니다) */
export default function AuditDialog({ initialType, onClose }: { initialType: AuditCategory | ""; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [type, setType] = useState<AuditCategory | "">(initialType);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [nonce, setNonce] = useState(0);
  // 조회 조건이 바뀌면 다시 불러옵니다. key가 다르면 "불러오는 중".
  const key = JSON.stringify({ type, from, to, nonce });
  const [data, setData] = useState<{ key: string; entries: Entry[]; more: boolean; note: string; error: string }>({ key: "", entries: [], more: false, note: "", error: "" });
  const [appending, setAppending] = useState(false);
  const loading = data.key !== key || appending;
  const { entries, more, note, error } = data;

  const fetchPage = useCallback(
    async (before?: number) => {
      const params = new URLSearchParams();
      if (type) params.set("type", type);
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      if (before) params.set("before", String(before));
      const response = await fetch(`/api/admin/audit?${params}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      return result as { entries: Entry[]; more: boolean; note?: string };
    },
    [type, from, to],
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  useEffect(() => {
    let active = true;
    fetchPage()
      .then((result) => active && setData({ key, entries: result.entries, more: result.more, note: result.note ?? "", error: "" }))
      .catch((problem) => active && setData({ key, entries: [], more: false, note: "", error: problem instanceof Error ? problem.message : "변경 기록을 불러오지 못했습니다." }));
    return () => {
      active = false;
    };
  }, [key, fetchPage]);

  async function loadMore() {
    setAppending(true);
    try {
      const result = await fetchPage(entries.at(-1)?.id);
      setData((current) => ({ ...current, entries: [...current.entries, ...result.entries], more: result.more }));
    } catch (problem) {
      setData((current) => ({ ...current, error: problem instanceof Error ? problem.message : "변경 기록을 불러오지 못했습니다." }));
    } finally {
      setAppending(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="audit-dialog"
      aria-labelledby="audit-dialog-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose(); // 바깥 클릭 시 닫기
      }}
    >
      <div className="audit-dialog-inner">
        <header className="audit-dialog-head">
          <h2 id="audit-dialog-title">
            <History size={20} /> 변경 기록
          </h2>
          <button type="button" className="audit-close" aria-label="닫기" onClick={onClose}>
            <X size={20} />
          </button>
        </header>
        <div className="audit-filters">
          <div className="audit-type-tabs" role="group" aria-label="종류">
            {([["", "전체"], ...Object.entries(auditCategories)] as [AuditCategory | "", string][]).map(([key, label]) => (
              <button type="button" key={key || "all"} aria-pressed={type === key} className={type === key ? "is-active" : ""} onClick={() => setType(key)}>
                {label}
              </button>
            ))}
          </div>
          <label>
            <span>시작</span>
            <input type="date" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)} />
          </label>
          <label>
            <span>종료</span>
            <input type="date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} />
          </label>
          <button type="button" className="admin-secondary" onClick={() => setNonce((value) => value + 1)} disabled={loading}>
            <RefreshCw size={14} /> 새로고침
          </button>
        </div>

        <div className="audit-list" aria-busy={loading}>
          {error && <p className="admin-error">{error}</p>}
          {note && <p className="admin-hint">{note}</p>}
          {!error && !loading && !entries.length && <p className="audit-empty">조건에 맞는 변경 기록이 없어요.</p>}
          {entries.map((entry) => {
            const view = describeAudit(entry);
            return (
              <article key={entry.id} className={`audit-item cat-${view.category}`}>
                <div className="audit-meta">
                  <time dateTime={entry.at}>{stamp(entry.at)}</time>
                  <span className="audit-actor">{entry.actor}</span>
                </div>
                <div className="audit-body">
                  <strong>
                    <span className="audit-badge">{view.categoryLabel}</span>
                    {view.title} <em>{view.action}</em>
                  </strong>
                  {view.changes.length > 0 && (
                    <ul>
                      {view.changes.slice(0, 12).map((line, index) => (
                        <li key={index}>{line}</li>
                      ))}
                      {view.changes.length > 12 && <li>외 {view.changes.length - 12}건</li>}
                    </ul>
                  )}
                </div>
              </article>
            );
          })}
          {loading && <p className="audit-empty">불러오는 중…</p>}
          {more && !loading && (
            <button type="button" className="admin-secondary audit-more" onClick={() => void loadMore()}>
              더 보기
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
