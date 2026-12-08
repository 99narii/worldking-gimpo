"use client";
import { useEffect, useState } from "react";
import { CalendarDays, CheckCircle2, Crown, Download, FileSignature, ShieldAlert } from "lucide-react";
import { contractClauses, contractIntro, lineParts, type ContractTerms, koreanDate, scheduleRowLabel } from "../lib/contract";
import { STORE_INFO } from "../lib/site-info";
import { formatPhone } from "../lib/staff";
import SignaturePad from "./signature-pad";

const REISSUE = "계약서 재발급을 요청하세요.";
type Step = { kind: "checking" } | { kind: "invalid"; message: string } | { kind: "verify" } | { kind: "form"; terms: ContractTerms } | { kind: "done"; image: string; fileName: string; name: string };

async function call(body: Record<string, unknown>) {
  const response = await fetch("/api/contract", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const result = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, result };
}

export default function ContractApp({ token }: { token: string }) {
  const [step, setStep] = useState<Step>({ kind: "checking" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // 첫 화면: 링크가 쓸 수 있는지 확인
  useEffect(() => {
    let active = true;
    void call({ action: "check", token }).then(({ ok, result }) => {
      if (active) setStep(ok ? { kind: "verify" } : { kind: "invalid", message: result.error || REISSUE });
    });
    return () => {
      active = false;
    };
  }, [token]);

  const handle = (status: number, message: string) => {
    if (status === 410) setStep({ kind: "invalid", message: message || REISSUE });
    else setError(message || "처리하지 못했어요. 잠시 후 다시 시도해 주세요.");
  };

  return (
    <main className="contract-page">
      <header className="contract-brand">
        <Crown size={22} fill="currentColor" />
        <span>
          WORLD<b>KING</b> <small>전자 근로계약서</small>
        </span>
      </header>

      {step.kind === "checking" && <p className="contract-muted">계약서를 확인하고 있어요…</p>}

      {step.kind === "invalid" && (
        <section className="contract-card contract-center">
          <ShieldAlert size={40} />
          <h1>{step.message}</h1>
          <p className="contract-muted">링크가 만료되었거나 이미 제출되었을 수 있어요. 매장에 새 링크를 요청해 주세요.</p>
        </section>
      )}

      {step.kind === "verify" && (
        <VerifyStep
          busy={busy}
          error={error}
          onSubmit={async (name, phone) => {
            setBusy(true);
            setError("");
            const { ok, status, result } = await call({ action: "verify", token, name, phone });
            setBusy(false);
            if (ok) setStep({ kind: "form", terms: result.terms });
            else handle(status, result.error);
          }}
        />
      )}

      {step.kind === "form" && (
        <FormStep
          terms={step.terms}
          busy={busy}
          error={error}
          onSubmit={async (fields) => {
            setBusy(true);
            setError("");
            const { ok, status, result } = await call({ action: "submit", token, ...fields });
            setBusy(false);
            if (ok) {
              setStep({ kind: "done", image: result.image, fileName: result.fileName, name: String(fields.name).trim() });
              window.scrollTo({ top: 0 });
            } else if (status === 401 && /본인 확인/.test(result.error ?? "")) {
              setError("");
              setStep({ kind: "verify" });
            } else handle(status, result.error);
          }}
        />
      )}

      {step.kind === "done" && <DoneStep image={step.image} fileName={step.fileName} name={step.name} />}
    </main>
  );
}

function VerifyStep({ busy, error, onSubmit }: { busy: boolean; error: string; onSubmit: (name: string, phone: string) => void }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  return (
    <form
      className="contract-card"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(name, phone);
      }}
    >
      <FileSignature size={34} className="contract-icon" />
      <h1>본인 확인</h1>
      <p className="contract-muted">매장에 등록된 이름과 연락처를 입력하면 근로계약서가 열려요.</p>
      <label className="contract-field">
        <span>이름</span>
        <input required maxLength={30} value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" placeholder="홍길동" />
      </label>
      <label className="contract-field">
        <span>연락처</span>
        <input required type="tel" inputMode="numeric" value={phone} onChange={(event) => setPhone(formatPhone(event.target.value))} autoComplete="tel" placeholder="010-1234-5678" />
      </label>
      {error && (
        <p className="contract-error" role="alert">
          {error}
        </p>
      )}
      <button className="contract-primary" disabled={busy || !name.trim() || phone.replace(/\D/g, "").length < 10}>
        {busy ? "확인 중…" : "계약서 보기"}
      </button>
    </form>
  );
}

type Fields = { name: string; birthDate: string; bank: string; accountNumber: string; accountHolder: string; address: string; agreeContent: boolean; agreePrivacy: boolean; signature: string };

function FormStep({ terms, busy, error, onSubmit }: { terms: ContractTerms; busy: boolean; error: string; onSubmit: (fields: Fields) => void }) {
  const [fields, setFields] = useState<Fields>({ name: terms.employee.name, birthDate: "", bank: "", accountNumber: "", accountHolder: terms.employee.name, address: "", agreeContent: false, agreePrivacy: false, signature: "" });
  const set = <K extends keyof Fields>(key: K, value: Fields[K]) => setFields((current) => ({ ...current, [key]: value }));
  const ready =
    fields.name.trim() && /^\d{6}$/.test(fields.birthDate) && fields.bank.trim() && /^[0-9-]{4,30}$/.test(fields.accountNumber) && fields.accountHolder.trim() && fields.address.trim() && fields.agreeContent && fields.agreePrivacy && fields.signature;
  return (
    <>
      <article className="contract-card contract-document" aria-label="근로계약서 내용">
        <h1>{terms.title}</h1>
        <p>{contractIntro(terms)}</p>
        {contractClauses(terms).map((clause) => (
          <section key={clause.title}>
            <h2>{clause.title}</h2>
            {clause.table && (
              <ul className="contract-schedule">
                {clause.table.map((row) => (
                  <li key={row.day}>{scheduleRowLabel(row)}</li>
                ))}
              </ul>
            )}
            {clause.lines.map((line, index) => (
              <p key={index}>{lineParts(line).map((part, i) => (part.bold ? <strong key={i}>{part.text}</strong> : part.text))}</p>
            ))}
          </section>
        ))}
        <section className="contract-parties">
          <p>
            <b>사업주</b> {terms.employer.name} ({STORE_INFO.businessNumber}) · 대표 {terms.employer.representative} · {terms.employer.phone}
          </p>
          <p>{terms.employer.address}</p>
          <p className="contract-muted">근로개시일 {koreanDate(terms.startDate)}</p>
        </section>
      </article>

      <form
        className="contract-card"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready) onSubmit(fields);
        }}
      >
        <h2 className="contract-form-title">근로자 정보 입력</h2>
        <div className="contract-grid">
          <label className="contract-field">
            <span>이름</span>
            <input required maxLength={30} value={fields.name} onChange={(event) => set("name", event.target.value)} />
          </label>
          <label className="contract-field">
            <span>생년월일 (6자리)</span>
            <input required inputMode="numeric" maxLength={6} placeholder="991231" value={fields.birthDate} onChange={(event) => set("birthDate", event.target.value.replace(/\D/g, "").slice(0, 6))} />
          </label>
          <label className="contract-field">
            <span>은행</span>
            <input required maxLength={20} placeholder="국민은행" value={fields.bank} onChange={(event) => set("bank", event.target.value)} />
          </label>
          <label className="contract-field">
            <span>계좌번호</span>
            <input required inputMode="numeric" maxLength={30} placeholder="숫자와 - 만 입력" value={fields.accountNumber} onChange={(event) => set("accountNumber", event.target.value.replace(/[^0-9-]/g, ""))} />
          </label>
          <label className="contract-field">
            <span>예금주</span>
            <input required maxLength={30} value={fields.accountHolder} onChange={(event) => set("accountHolder", event.target.value)} />
          </label>
          <label className="contract-field contract-wide">
            <span>주소</span>
            <input required maxLength={200} placeholder="도로명 주소와 상세 주소" value={fields.address} onChange={(event) => set("address", event.target.value)} autoComplete="street-address" />
          </label>
        </div>

        <label className="contract-check">
          <input type="checkbox" checked={fields.agreeContent} onChange={(event) => set("agreeContent", event.target.checked)} />
          <span>위 근로계약서의 내용을 모두 확인했으며 이에 동의합니다.</span>
        </label>
        <label className="contract-check">
          <input type="checkbox" checked={fields.agreePrivacy} onChange={(event) => set("agreePrivacy", event.target.checked)} />
          <span>
            [필수] 개인정보 수집·이용 동의
            <small>
              수집 항목: 생년월일, 주소, 급여 계좌, 서명 · 목적: 근로계약 체결과 이행, 급여 지급, 4대보험 등 신고 · 보유 기간: 근로관계 종료 후 3년(근로기준법에 따른 계약서류 보존)
            </small>
          </span>
        </label>

        <span className="contract-sign-label">전자서명</span>
        <SignaturePad onChange={(png) => set("signature", png)} />

        {error && (
          <p className="contract-error" role="alert">
            {error}
          </p>
        )}
        <button className="contract-primary" disabled={busy || !ready}>
          {busy ? "제출하는 중…" : "서명하고 제출하기"}
        </button>
        {!ready && <p className="contract-muted contract-hint">모든 칸 입력, 두 가지 동의, 서명을 마치면 제출할 수 있어요.</p>}
      </form>
    </>
  );
}

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/**
 * 계약서 이미지 저장.
 * - 아이폰: 공유 창 → "이미지 저장"으로 사진 앱에 저장 (웹은 사진 앱에 직접 쓸 수 없어 공유 창을 씁니다)
 * - 갤럭시 등: 새 창 없이 파일로 내려받기 → 갤러리 "다운로드" 앨범
 */
async function saveContractImage(image: string, fileName: string): Promise<"shared" | "downloaded" | "cancelled"> {
  const blob = await (await fetch(image)).blob();
  const file = new File([blob], fileName, { type: "image/png" });
  if (isIOS() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return "shared";
    } catch (error) {
      if ((error as Error).name === "AbortError") return "cancelled";
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return "downloaded";
}

/** 직원 스케줄 페이지 (계약 완료 화면에서 안내) */
const SCHEDULE_URL = "https://worldking-gimpo.kr/schedule";

function DoneStep({ image, fileName, name }: { image: string; fileName: string; name: string }) {
  const [saved, setSaved] = useState(false);
  const [notice, setNotice] = useState("");
  // 저장하기 전에 페이지를 닫거나 이동하려 하면 한 번 더 묻습니다(브라우저가 지원하는 경우).
  useEffect(() => {
    if (saved) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saved]);

  return (
    <section className="contract-card contract-done">
      <CheckCircle2 size={44} />
      <h1>
        제출이 완료되었습니다.
        <br />
        앞으로 잘 부탁드립니다.
      </h1>
      <div className="contract-warning" role="alert">
        <ShieldAlert size={18} />
        <span>
          <b>이 화면을 나가면 링크가 만료되어 계약서를 다시 볼 수 없어요.</b> 지금 바로 이미지를 저장해 주세요.
        </span>
      </div>
      <button
        type="button"
        className="contract-primary"
        onClick={async () => {
          try {
            const result = await saveContractImage(image, fileName);
            if (result === "cancelled") return;
            setSaved(true);
            setNotice(result === "shared" ? "공유 창에서 '이미지 저장'을 누르면 사진 앱에 저장돼요." : "저장했어요. 갤러리의 '다운로드' 앨범이나 내 파일에서 볼 수 있어요.");
          } catch {
            setNotice("저장하지 못했어요. 아래 이미지를 길게 눌러 저장해 주세요.");
          }
        }}
      >
        <Download size={18} /> 계약서 이미지 저장
      </button>
      {notice && <p className="contract-notice">{notice}</p>}
      <p className="contract-muted contract-hint">저장이 안 되면 아래 이미지를 길게 눌러 &apos;이미지 저장&apos;을 선택해 주세요. (카카오톡에서 열었다면 이 방법이 가장 확실해요)</p>
      {/* data URL 이미지라 next/image 최적화 대상이 아닙니다 */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="contract-result" src={image} alt="서명이 완료된 근로계약서" />
      <p className="contract-cheer">{name}님의 앞날을 항상 응원하겠습니다.</p>
      <div className="contract-next">
        <p>
          <b>근로계약서 작성이 완료되었어요.</b>
          <br />
          앞으로 아래 링크에서 내 근무 스케줄과 예상 급여, 급여명세서까지 확인할 수 있어요. (생년월일 6자리로 로그인)
        </p>
        {/* 새 탭으로 열어 이 화면(계약서 저장)이 닫히지 않게 합니다 */}
        <a href={SCHEDULE_URL} target="_blank" rel="noopener noreferrer" className="contract-next-link">
          <CalendarDays size={18} /> {SCHEDULE_URL.replace(/^https?:\/\//, "")}
        </a>
      </div>
    </section>
  );
}
