"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CalendarDays, Pencil, RefreshCw, Save } from "lucide-react";
import { addDays, type DailySale, emptyAmounts, gross, koreaDate, net, saleFields, type SalesGroup, summarizeSales, weekStart } from "../lib/sales";
import { EmptyState, Field } from "./admin-ui";

const groups: { key: SalesGroup; label: string }[] = [{ key: "day", label: "일별" }, { key: "week", label: "주별" }, { key: "month", label: "월별" }, { key: "weekday", label: "요일별" }, { key: "year", label: "연도별" }];
const won = (value: number) => `${value.toLocaleString("ko-KR")}원`;
function emptySale(date: string): DailySale { return { date, ...emptyAmounts, note: "", revision: 0, updatedAt: "" }; }
export default function SalesPanel() {
  const router = useRouter();
  const [today] = useState(koreaDate);
  const [sales, setSales] = useState<DailySale[]>([]);
  const [draft, setDraft] = useState(() => emptySale(today));
  const [group, setGroup] = useState<SalesGroup>("month");
  const [from, setFrom] = useState(`${today.slice(0, 4)}-01-01`);
  const [to, setTo] = useState(today);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState("local");
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/admin/sales", { cache: "no-store", signal: controller.signal }).then(async (response) => {
      if (response.status === 401) { router.replace("/admin/login"); router.refresh(); return; }
      const result = await response.json(); if (!response.ok) throw new Error(result.error);
      setSales(result.sales); setMode(result.mode); setDraft(result.sales.find((sale: DailySale) => sale.date === today) ?? emptySale(today));
    }).catch((error) => { if (error.name !== "AbortError") setError(error.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [today, router]);
  const rangeValid = !!from && !!to && from <= to;
  const selected = rangeValid ? sales.filter((sale) => sale.date >= from && sale.date <= to) : [];
  const summary = rangeValid ? summarizeSales(sales, group, from, to) : [];
  const totalGross = selected.reduce((sum, sale) => sum + gross(sale), 0);
  const totalRefund = selected.reduce((sum, sale) => sum + sale.refund, 0);
  const max = Math.max(1, ...summary.map((item) => Math.abs(item.net)));
  function chooseDate(date: string) { setDraft(sales.find((sale) => sale.date === date) ?? emptySale(date)); setFeedback(""); setError(""); }
  function preset(period: string) {
    if (period === "week") { setFrom(weekStart(today)); setTo(addDays(weekStart(today), 6)); }
    if (period === "month") { setFrom(`${today.slice(0, 7)}-01`); setTo(today); }
    if (period === "year") { setFrom(`${today.slice(0, 4)}-01-01`); setTo(today); }
  }
  return <div className="sales-workspace"><div className="admin-tip sales-mode"><CalendarDays size={17} /><span>{mode === "supabase" ? "Supabase에 매출이 저장됩니다." : "현재 매출은 개발 서버의 .local-data 파일에 저장됩니다. Supabase 연결 후 공용 DB로 전환됩니다."} 금액은 원 단위이며, 순매출은 매출 합계에서 환불을 차감합니다.</span></div>{error && <p className="admin-error" role="alert">{error}</p>}{feedback && <p className="admin-feedback" role="status">{feedback}</p>}<div className="sales-layout"><section className="admin-card sales-entry"><div className="admin-card-heading"><h2>일일 매출 입력</h2><span className="admin-pill">{draft.revision ? "기존 내역 수정" : "새 기록"}</span></div><form onSubmit={async (event) => {
    event.preventDefault(); if (saving || loading) return; setSaving(true); setError(""); setFeedback("");
    try { const response = await fetch("/api/admin/sales", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...draft, expectedRevision: draft.revision }) }); const result = await response.json(); if (response.status === 401) { router.replace("/admin/login"); router.refresh(); return; } if (!response.ok) throw new Error(result.error); setSales(result.sales); setMode(result.mode); setDraft(result.sales.find((sale: DailySale) => sale.date === draft.date)); setFeedback(`${draft.date} 매출을 저장했습니다.`); }
    catch (error) { setError(error instanceof Error ? error.message : "저장하지 못했습니다."); } finally { setSaving(false); }
  }}><fieldset disabled={loading || saving} className="admin-workspace"><Field label="매출일"><input required type="date" min="2000-01-01" max={today} value={draft.date} onChange={(event) => chooseDate(event.target.value)} /></Field>{Object.entries(saleFields).map(([key, label]) => <Field key={key} label={`${label} (원)`}><input inputMode="numeric" required type="number" min="0" max="1000000000" step="1" value={draft[key as keyof typeof saleFields]} onChange={(event) => setDraft({ ...draft, [key]: event.target.value === "" ? 0 : Number(event.target.value) })} /></Field>)}<div className="sales-entry-total"><span>순매출</span><strong>{won(net(draft))}</strong></div><Field label="메모"><textarea rows={2} maxLength={1000} placeholder="영업 특이사항, 환불 사유 등" value={draft.note} onChange={(event) => setDraft({ ...draft, note: event.target.value })} /></Field><p className="admin-hint">날짜당 1건으로 저장됩니다. 기존 날짜는 불러온 금액을 수정하며, 중복으로 합산되지 않습니다.</p><button className="admin-primary sales-save" type="submit"><Save size={16} />{saving ? "저장 중…" : "매출 저장"}</button></fieldset></form></section><div className="sales-analysis"><section className="admin-card"><div className="admin-card-heading"><h2>매출 분석</h2><button className="admin-secondary" onClick={() => window.location.reload()}><RefreshCw size={14} />새로고침</button></div><div className="sales-group-tabs">{groups.map((item) => <button key={item.key} aria-pressed={group === item.key} className={group === item.key ? "active" : ""} onClick={() => { setGroup(item.key); if (item.key === "year") { setFrom(`${Number(today.slice(0, 4)) - 4}-01-01`); setTo(today); } }}>{item.label}</button>)}</div><div className="sales-range"><Field label="조회 시작일"><input type="date" min="2000-01-01" max={to || undefined} value={from} onChange={(event) => setFrom(event.target.value)} /></Field><Field label="조회 종료일"><input type="date" min={from || undefined} value={to} onChange={(event) => setTo(event.target.value)} /></Field></div><div className="sales-presets"><button onClick={() => preset("week")}>이번 주</button><button onClick={() => preset("month")}>이번 달</button><button onClick={() => preset("year")}>올해</button></div>{!rangeValid && <p className="admin-error">조회 시작일과 종료일을 확인해 주세요.</p>}<div className="sales-summary"><div><span>총매출</span><strong>{won(totalGross)}</strong></div><div><span>환불</span><strong>{won(totalRefund)}</strong></div><div className="sales-net"><span>순매출</span><strong>{won(totalGross - totalRefund)}</strong></div><div><span>입력일 평균 순매출</span><strong>{won(selected.length ? Math.round((totalGross - totalRefund) / selected.length) : 0)}</strong><small>{selected.length}일 입력</small></div></div><p className="admin-hint">주간: 월~일 · 요일별 평균: 입력한 날짜 기준 · 미입력일은 평균에서 제외하고, 입력한 0원은 포함합니다.</p>{loading ? <EmptyState>매출 내역을 불러오고 있어요…</EmptyState> : !selected.length ? <EmptyState>선택한 기간에 입력된 매출이 없습니다.</EmptyState> : <><div className="sales-chart" aria-label={`${groups.find((item) => item.key === group)?.label} 순매출 차트`}>{summary.map((item) => <div className="sales-chart-row" key={item.key}><span>{item.label}</span><div className="sales-chart-track"><i className={item.net < 0 ? "negative" : ""} style={{ width: `${Math.abs(item.net) / max * 100}%` }} /></div><strong>{won(item.net)}</strong></div>)}</div><div className="sales-table-scroll"><table className="sales-table"><caption>{groups.find((item) => item.key === group)?.label} 매출 집계</caption><thead><tr><th>기간</th><th>총매출</th><th>환불</th><th>순매출</th><th>입력일</th><th>평균</th></tr></thead><tbody>{summary.map((item) => <tr key={item.key}><th>{item.label}</th><td>{won(item.gross)}</td><td>{won(item.refund)}</td><td><strong>{won(item.net)}</strong></td><td>{item.days}일</td><td>{won(item.average)}</td></tr>)}</tbody></table></div></>}</section><section className="admin-card sales-history"><div className="admin-card-heading"><h2>일일 입력 내역</h2><span>{selected.length}건</span></div>{selected.length ? selected.slice().sort((a, b) => b.date.localeCompare(a.date)).map((sale) => <button className="sales-history-row" key={sale.date} onClick={() => { chooseDate(sale.date); document.querySelector('.sales-entry')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}><span><strong>{sale.date}</strong><small>{sale.note || "메모 없음"}</small></span><strong>{won(net(sale))}</strong><Pencil size={15} /></button>) : <EmptyState>기간 내 저장된 내역이 없습니다.</EmptyState>}</section></div></div></div>;
}
