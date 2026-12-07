"use client";
import { useEffect, useRef, useState } from "react";
import { ReceiptText, X } from "lucide-react";
import PayslipView from "../components/payslip-view";
import { monthLabel, type Payslip } from "../lib/payslip";
import { won } from "../lib/staff";

/** 직원 상세: 지급한 급여명세서 목록(읽기 전용). 작성·수정은 급여 탭에서 합니다. */
export default function PayslipHistory({ staffId }: { staffId: string }) {
  const [state, setState] = useState<{ staffId: string; list: Payslip[]; error: string }>({ staffId: "", list: [], error: "" });
  const [open, setOpen] = useState<Payslip | null>(null);
  const loading = state.staffId !== staffId;

  useEffect(() => {
    let active = true;
    fetch(`/api/admin/payroll?staffId=${encodeURIComponent(staffId)}`, { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        if (active) setState({ staffId, list: result.payslips, error: "" });
      })
      .catch((problem) => active && setState({ staffId, list: [], error: problem instanceof Error ? problem.message : "불러오지 못했어요." }));
    return () => {
      active = false;
    };
  }, [staffId]);

  return (
    <div className="contract-box payslip-history">
      <div className="contract-box-head">
        <ReceiptText size={18} />
        <strong>급여 지급 내역</strong>
        {!loading && <span className="contract-state">{state.list.length ? `${state.list.length}건` : "없음"}</span>}
      </div>
      {loading && <p className="admin-hint">불러오는 중…</p>}
      {state.error && !loading && <p className="admin-error">{state.error}</p>}
      {!loading && state.list.length > 0 && (
        <ul className="contract-history">
          {state.list.slice(0, 12).map((slip) => (
            <li key={slip.id}>
              <span>
                {monthLabel(slip.month)}분 · 실지급 {won(slip.net)}
              </span>
              <button type="button" className="admin-link-button" onClick={() => setOpen(slip)}>
                보기
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="admin-hint">명세서 작성·수정은 왼쪽 메뉴의 [급여]에서 해요.</p>
      {open && <PayslipDialog slip={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function PayslipDialog({ slip, onClose }: { slip: Payslip; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);
  return (
    <dialog ref={ref} className="audit-dialog payroll-dialog" aria-label={`${monthLabel(slip.month)}분 급여명세서`} onClose={onClose} onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div className="audit-dialog-inner">
        <header className="audit-dialog-head">
          <h2>급여명세서</h2>
          <button type="button" className="audit-close" aria-label="닫기" onClick={onClose}>
            <X size={18} />
          </button>
        </header>
        <div className="payroll-dialog-body">
          <PayslipView slip={slip} />
        </div>
      </div>
    </dialog>
  );
}
