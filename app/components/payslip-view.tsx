import { formatMinutes } from "../lib/attendance";
import { monthLabel, type Payslip, payslipTaxLabel } from "../lib/payslip";
import { STORE_INFO } from "../lib/site-info";
import { won } from "../lib/staff";
import "./payslip.css";

const dateText = (date: string) => `${date.slice(0, 4)}. ${Number(date.slice(5, 7))}. ${Number(date.slice(8, 10))}.`;

/** 급여명세서(임금명세서) 한 장. 직원 스케줄 페이지와 관리자 화면이 같이 씁니다. */
export default function PayslipView({ slip, birthDate }: { slip: Payslip; birthDate?: string }) {
  return (
    <article className="payslip" aria-label={`${monthLabel(slip.month)}분 급여명세서`}>
      <header className="payslip-head">
        <h3>{monthLabel(slip.month)}분 급여명세서</h3>
        <span>{STORE_INFO.name}</span>
      </header>
      <dl className="payslip-meta">
        <div>
          <dt>성명</dt>
          <dd>
            {slip.staffName}
            {birthDate ? ` (${birthDate})` : ""}
          </dd>
        </div>
        <div>
          <dt>지급일</dt>
          <dd>{dateText(slip.payDate)}</dd>
        </div>
        <div>
          <dt>근무</dt>
          <dd>{slip.workMinutes > 0 ? `${slip.workDays}일 · ${formatMinutes(slip.workMinutes)}` : "근태 기록 없음"}</dd>
        </div>
        <div>
          <dt>{slip.basis === "monthly" ? "월급" : "시급"}</dt>
          <dd>{won(slip.basis === "monthly" ? slip.monthlySalary : slip.hourlyWage)}</dd>
        </div>
        <div>
          <dt>신고 유형</dt>
          <dd>{payslipTaxLabel(slip.taxType)}</dd>
        </div>
      </dl>

      <section className="payslip-block">
        <h4>지급 내역</h4>
        <ul>
          {slip.earnings.map((item, index) => (
            <li key={index}>
              <span>
                {item.label}
                {item.detail && <small>{item.detail}</small>}
              </span>
              <b>{won(item.amount)}</b>
            </li>
          ))}
        </ul>
        <p className="payslip-subtotal">
          <span>지급 합계</span>
          <b>{won(slip.gross)}</b>
        </p>
      </section>

      <section className="payslip-block is-deduction">
        <h4>공제 내역</h4>
        {slip.deductions.length ? (
          <ul>
            {slip.deductions.map((item, index) => (
              <li key={index}>
                <span>
                  {item.label}
                  {item.detail && <small>{item.detail}</small>}
                </span>
                <b>- {won(item.amount)}</b>
              </li>
            ))}
          </ul>
        ) : (
          <p className="payslip-empty">공제 없음</p>
        )}
        <p className="payslip-subtotal">
          <span>공제 합계</span>
          <b>- {won(slip.totalDeduction)}</b>
        </p>
      </section>

      <p className="payslip-net">
        <span>실지급액</span>
        <strong>{won(slip.net)}</strong>
      </p>
      {slip.note && <p className="payslip-note">{slip.note}</p>}
    </article>
  );
}
