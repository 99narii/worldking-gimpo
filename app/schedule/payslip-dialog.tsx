"use client";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import PayslipView from "../components/payslip-view";
import { monthLabel, type Payslip } from "../lib/payslip";

type Data = { name: string; birthDate: string; payslips: Payslip[] };

/** 직원 본인의 급여명세서(대표가 실제 지급 후 저장한 달만). 위에서 달을 고르면 그 달 명세서를 보여 줍니다. */
export default function PayslipDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState("");

  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
    let active = true;
    fetch("/api/schedule/payslips", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        if (active) setData(result);
      })
      .catch((problem) => active && setError(problem instanceof Error ? problem.message : "불러오지 못했어요."));
    return () => {
      active = false;
    };
  }, []);

  const list = data?.payslips ?? [];
  const slip = list.find((item) => item.month === selected) ?? list[0];
  return (
    <dialog ref={ref} className="schedule-dialog" aria-labelledby="payslip-title" onClose={onClose} onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div className="schedule-dialog-inner">
        <header className="schedule-dialog-head">
          <h2 id="payslip-title">급여명세서</h2>
          <button type="button" aria-label="닫기" onClick={onClose}>
            <X size={20} />
          </button>
        </header>
        {list.length > 1 && (
          <div className="schedule-payslip-months" role="tablist" aria-label="급여 월">
            {list.map((item) => (
              <button key={item.id} type="button" role="tab" aria-selected={item.id === slip?.id} className={item.id === slip?.id ? "is-active" : ""} onClick={() => setSelected(item.month)}>
                {monthLabel(item.month)}
              </button>
            ))}
          </div>
        )}
        <div className="schedule-dialog-body">
          {error ? (
            <p className="schedule-error">{error}</p>
          ) : !data ? (
            <p className="schedule-loading">불러오는 중…</p>
          ) : slip ? (
            <PayslipView slip={slip} birthDate={data.birthDate} />
          ) : (
            <p className="schedule-payslip-empty">아직 받은 급여명세서가 없어요. 급여가 지급되면 여기에서 볼 수 있어요.</p>
          )}
        </div>
      </div>
    </dialog>
  );
}
