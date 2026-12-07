"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCheck, ChevronLeft, ChevronRight, Eye, FilePen, Plus, RotateCcw, Trash2, X } from "lucide-react";
import PayslipView from "../components/payslip-view";
import { formatMinutes, koreaDate } from "../lib/attendance";
import { monthLabel, type PayItem, type Payslip, type PayrollRow, payslipTaxLabel, previousMonth, sumItems } from "../lib/payslip";
import { won } from "../lib/staff";

type MonthData = { month: string; defaultPayDate: string; rows: PayrollRow[] };
const shiftMonth = (month: string, offset: number) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + offset, 1)).toISOString().slice(0, 7);
const net = (items: { earnings: PayItem[]; deductions: PayItem[] }) => sumItems(items.earnings) - sumItems(items.deductions);

async function api(method: string, body?: unknown, query = "") {
  const response = await fetch(`/api/admin/payroll${query}`, {
    method,
    cache: "no-store",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error ?? "요청을 처리하지 못했어요.");
  return result;
}

/** 관리자 "급여" 탭 (대표 전용): 근태로 계산한 초안을 확인·수정해 지급 완료로 저장하면 직원 스케줄 페이지에 명세서가 보입니다. */
export default function PayrollPanel() {
  const [month, setMonth] = useState(() => previousMonth(koreaDate()));
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState<{ key: string; data: MonthData | null; error: string }>({ key: "", data: null, error: "" });
  const [payDate, setPayDate] = useState<{ month: string; value: string }>({ month: "", value: "" });
  const [editing, setEditing] = useState<{ row: PayrollRow; mode: "edit" | "view" } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const key = `${month}:${nonce}`;
  const loading = state.key !== key;
  const data = loading ? null : state.data;
  const date = payDate.month === month && payDate.value ? payDate.value : data?.defaultPayDate ?? "";

  useEffect(() => {
    let active = true;
    api("GET", undefined, `?month=${month}`)
      .then((result: MonthData) => active && setState({ key, data: result, error: "" }))
      .catch((problem) => active && setState({ key, data: null, error: problem instanceof Error ? problem.message : "불러오지 못했어요." }));
    return () => {
      active = false;
    };
  }, [key, month]);
  const reload = useCallback(() => setNonce((value) => value + 1), []);

  const rows = data?.rows ?? [];
  const unpaid = rows.filter((row) => !row.saved && sumItems(row.draft.earnings) > 0);
  const paid = rows.filter((row) => row.saved);
  const paidNet = paid.reduce((sum, row) => sum + (row.saved?.net ?? 0), 0);

  async function payAll() {
    if (!unpaid.length) return;
    if (!window.confirm(`${unpaid.map((row) => row.name).join(", ")} ${unpaid.length}명을 계산된 금액 그대로 지급 완료로 저장할까요?\n지급일: ${date}\n저장하면 직원 스케줄 페이지에 명세서가 보여요.`)) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await api("POST", { month, payDate: date, staffIds: unpaid.map((row) => row.staffId) });
      setMessage({ text: `${result.saved}명의 급여명세서를 저장했어요.`, error: false });
      reload();
    } catch (problem) {
      setMessage({ text: problem instanceof Error ? problem.message : "저장하지 못했어요.", error: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="admin-card payroll-panel">
      <div className="payroll-toolbar">
        <div className="sales-period-nav payroll-month">
          <button type="button" className="admin-secondary" aria-label="이전 달" onClick={() => setMonth(shiftMonth(month, -1))}>
            <ChevronLeft size={16} />
          </button>
          <strong>{monthLabel(month)}분</strong>
          <button type="button" className="admin-secondary" aria-label="다음 달" onClick={() => setMonth(shiftMonth(month, 1))}>
            <ChevronRight size={16} />
          </button>
        </div>
        <label className="payroll-paydate">
          <span>지급일</span>
          <input type="date" value={date} onChange={(event) => setPayDate({ month, value: event.target.value })} />
        </label>
        <button type="button" className="admin-primary" disabled={busy || loading || !unpaid.length || !date} onClick={() => void payAll()}>
          <CheckCheck size={16} /> 미지급 {unpaid.length}명 계산값대로 지급 완료
        </button>
      </div>

      <p className="payroll-summary">
        지급 완료 <b>{paid.length}</b> / {rows.length}명 · 실지급 합계 <b>{won(paidNet)}</b>
      </p>
      {message && <p className={message.error ? "admin-error" : "admin-hint payroll-message"}>{message.text}</p>}
      {state.error && !loading && <p className="admin-error">{state.error}</p>}
      {loading && <p className="admin-hint">불러오는 중…</p>}
      {data && !rows.length && <p className="admin-hint">{monthLabel(month)}에 저장된 근태 기록이나 재직 중인 매니저가 없어요.</p>}

      {rows.length > 0 && (
        <div className="attendance-table-scroll">
          <table className="sales-table payroll-table">
            <thead>
              <tr>
                <th>직원</th>
                <th>근무</th>
                <th>지급 합계</th>
                <th>공제</th>
                <th>실지급</th>
                <th>상태</th>
                <th aria-label="작업" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const slip = row.saved;
                const values = slip ?? row.draft;
                return (
                  <tr key={row.staffId} className={slip ? "is-paid" : ""}>
                    <td>
                      <strong>{row.name}</strong>
                      <small>
                        {row.role === "manager" ? "매니저" : "크루"} · {payslipTaxLabel(values.taxType)}
                        {!row.active && " · 퇴사"}
                      </small>
                    </td>
                    <td>
                      {values.workDays}일 · {formatMinutes(values.workMinutes)}
                    </td>
                    <td>{won(sumItems(values.earnings))}</td>
                    <td>- {won(sumItems(values.deductions))}</td>
                    <td className="pay">{won(net(values))}</td>
                    <td>{slip ? <span className="payroll-state done">지급 완료 · {Number(slip.payDate.slice(5, 7))}/{Number(slip.payDate.slice(8))}</span> : <span className="payroll-state">미지급 (계산값)</span>}</td>
                    <td>
                      <div className="payroll-actions">
                      {slip && (
                        <button type="button" className="admin-secondary" onClick={() => setEditing({ row, mode: "view" })}>
                          <Eye size={14} /> 보기
                        </button>
                      )}
                      <button type="button" className="admin-secondary" onClick={() => setEditing({ row, mode: "edit" })}>
                        <FilePen size={14} /> {slip ? "수정" : "작성"}
                      </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="admin-hint">
        계산값 = 근태 관리에 저장된 기록 × 현재 시급(크루는 주휴수당 포함, 매니저는 월급)과 신고 유형별 기본 공제율이에요. 실제로 입금한 금액과 다르면 [작성/수정]에서 고친 뒤 저장해 주세요. 저장한
        금액이 그대로 직원의 급여명세서가 되고, 나중에 시급이 바뀌어도 바뀌지 않아요.
      </p>

      {editing && (
        <PayslipDialog
          key={`${editing.row.staffId}:${editing.mode}`}
          row={editing.row}
          month={month}
          mode={editing.mode}
          payDate={editing.row.saved?.payDate ?? date}
          onClose={() => setEditing(null)}
          onSaved={(text) => {
            setEditing(null);
            setMessage({ text, error: false });
            reload();
          }}
        />
      )}
    </section>
  );
}

type EditItem = { label: string; amount: string; detail: string };
const toEdit = (items: PayItem[]): EditItem[] => items.map((item) => ({ label: item.label, amount: String(item.amount), detail: item.detail ?? "" }));
const fromEdit = (items: EditItem[]): PayItem[] =>
  items
    .filter((item) => item.label.trim() || Number(item.amount))
    .map((item) => ({ label: item.label.trim(), amount: Number(item.amount.replace(/[^\d]/g, "")) || 0, ...(item.detail.trim() ? { detail: item.detail.trim() } : {}) }));

function ItemRows({ title, items, onChange, deduction }: { title: string; items: EditItem[]; onChange: (items: EditItem[]) => void; deduction?: boolean }) {
  const set = (index: number, patch: Partial<EditItem>) => onChange(items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  return (
    <fieldset className="payroll-items">
      <legend>{title}</legend>
      {items.map((item, index) => (
        <div key={index} className="payroll-item">
          <input aria-label={`${title} 항목 이름`} value={item.label} maxLength={30} placeholder={deduction ? "예: 소득세" : "예: 연장근로수당"} onChange={(event) => set(index, { label: event.target.value })} />
          <input
            aria-label={`${item.label || title} 금액`}
            inputMode="numeric"
            value={item.amount ? Number(item.amount).toLocaleString("ko-KR") : ""}
            placeholder="0"
            onChange={(event) => set(index, { amount: event.target.value.replace(/[^\d]/g, "").slice(0, 9) })}
          />
          <input aria-label={`${item.label || title} 계산 방법`} value={item.detail} maxLength={80} placeholder="계산 방법 (선택)" onChange={(event) => set(index, { detail: event.target.value })} />
          <button type="button" className="payroll-remove" aria-label={`${item.label || "항목"} 삭제`} onClick={() => onChange(items.filter((_, i) => i !== index))}>
            <X size={15} />
          </button>
        </div>
      ))}
      <button type="button" className="admin-secondary payroll-add" onClick={() => onChange([...items, { label: "", amount: "", detail: "" }])}>
        <Plus size={14} /> 항목 추가
      </button>
    </fieldset>
  );
}

function PayslipDialog({ row, month, mode, payDate, onClose, onSaved }: { row: PayrollRow; month: string; mode: "edit" | "view"; payDate: string; onClose: () => void; onSaved: (message: string) => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const source = row.saved ?? row.draft;
  const [earnings, setEarnings] = useState(() => toEdit(source.earnings));
  const [deductions, setDeductions] = useState(() => toEdit(source.deductions));
  const [note, setNote] = useState(row.saved?.note ?? "");
  const [date, setDate] = useState(payDate);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const current = { earnings: fromEdit(earnings), deductions: fromEdit(deductions) };
  const preview: Payslip = row.saved ?? {
    ...row.draft, id: "", staffId: row.staffId, month, payDate: date, staffName: row.name, gross: 0, totalDeduction: 0, net: 0, note: "", revision: 0, updatedAt: "",
  };

  async function save() {
    setBusy(true);
    setError("");
    try {
      await api("PUT", { staffId: row.staffId, month, payDate: date, ...current, note, expectedRevision: row.saved?.revision ?? 0 });
      onSaved(`${row.name}님 ${monthLabel(month)}분 급여명세서를 저장했어요.`);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "저장하지 못했어요.");
      setBusy(false);
    }
  }
  async function cancelPayment() {
    if (!row.saved || !window.confirm(`${row.name}님 ${monthLabel(month)}분 명세서를 지급 취소할까요? 직원 화면에서도 사라져요. (변경 기록에는 남아요)`)) return;
    setBusy(true);
    try {
      await api("DELETE", { id: row.saved.id, expectedRevision: row.saved.revision });
      onSaved(`${row.name}님 ${monthLabel(month)}분 명세서를 지급 취소했어요.`);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "취소하지 못했어요.");
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialogRef} className="audit-dialog payroll-dialog" aria-labelledby="payroll-dialog-title" onClose={onClose} onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div className="audit-dialog-inner">
        <header className="audit-dialog-head">
          <h2 id="payroll-dialog-title">
            {row.name} · {monthLabel(month)}분 {mode === "view" ? "급여명세서" : row.saved ? "명세서 수정" : "명세서 작성"}
          </h2>
          <button type="button" className="audit-close" aria-label="닫기" onClick={onClose}>
            <X size={18} />
          </button>
        </header>
        <div className="payroll-dialog-body">
          {mode === "view" && row.saved ? (
            <PayslipView slip={row.saved} />
          ) : (
            <>
              <label className="payroll-paydate">
                <span>지급일</span>
                <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
              </label>
              <ItemRows title="지급 항목" items={earnings} onChange={setEarnings} />
              <ItemRows title="공제 항목" items={deductions} onChange={setDeductions} deduction />
              <label className="payroll-note">
                <span>메모 (직원에게 보여요, 선택)</span>
                <textarea rows={2} maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} placeholder="예: 12/3 연장근무 1시간 포함" />
              </label>
              <dl className="payroll-totals">
                <div>
                  <dt>지급 합계</dt>
                  <dd>{won(sumItems(current.earnings))}</dd>
                </div>
                <div>
                  <dt>공제 합계</dt>
                  <dd>- {won(sumItems(current.deductions))}</dd>
                </div>
                <div className="is-net">
                  <dt>실지급액</dt>
                  <dd>{won(net(current))}</dd>
                </div>
              </dl>
              <p className="admin-hint">
                근무 {preview.workDays}일 · {formatMinutes(preview.workMinutes)} · {preview.basis === "monthly" ? `월급 ${won(preview.monthlySalary)}` : `시급 ${won(preview.hourlyWage)}`} (저장할 때 근태 기준으로 다시 적어요)
              </p>
              {error && <p className="admin-error">{error}</p>}
            </>
          )}
        </div>
        <footer className="payroll-dialog-foot">
          {mode === "view" ? (
            <button type="button" className="admin-secondary" onClick={onClose}>
              닫기
            </button>
          ) : (
            <>
              {row.saved && (
                <button type="button" className="admin-secondary payroll-danger" disabled={busy} onClick={() => void cancelPayment()}>
                  <Trash2 size={15} /> 지급 취소
                </button>
              )}
              <button
                type="button"
                className="admin-secondary"
                disabled={busy}
                onClick={() => {
                  setEarnings(toEdit(row.draft.earnings));
                  setDeductions(toEdit(row.draft.deductions));
                }}
              >
                <RotateCcw size={15} /> 계산값으로
              </button>
              <button type="button" className="admin-primary" disabled={busy || !current.earnings.length || !date} onClick={() => void save()}>
                <CheckCheck size={15} /> {busy ? "저장 중…" : "지급 완료로 저장"}
              </button>
            </>
          )}
        </footer>
      </div>
    </dialog>
  );
}
