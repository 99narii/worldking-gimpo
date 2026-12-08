/* eslint-disable @next/next/no-img-element -- ImageResponse(Satori)는 <img>로만 이미지를 그립니다 */
import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { STORE_INFO } from "../site-info";
import { contractClauses, contractIntro, lineParts, type ContractSigner, type ContractTerms, koreanDate, scheduleRowLabel } from "../contract";

// A4 세로 비율(150dpi 근처). 글꼴: Pretendard(SIL OFL, assets/fonts)
const WIDTH = 1240;
const HEIGHT = 1754;
let assets: Promise<{ regular: Buffer; bold: Buffer; seal: string }> | undefined;
function loadAssets() {
  assets ??= Promise.all([
    readFile(join(process.cwd(), "assets/fonts/Pretendard-Regular.otf")),
    readFile(join(process.cwd(), "assets/fonts/Pretendard-Bold.otf")),
    readFile(join(process.cwd(), "public/sign.png")),
  ]).then(([regular, bold, seal]) => ({ regular, bold, seal: `data:image/png;base64,${seal.toString("base64")}` }));
  return assets;
}

const ink = "#1f1d24";
const muted = "#5d5868";
const line = "#cfcad8";

/** 서명 완료된 계약서 PNG. signedAt은 ISO 시각. */
export async function renderContractImage(terms: ContractTerms, signer: ContractSigner, signaturePng: string, signedAt: string): Promise<Buffer> {
  const { regular, bold, seal } = await loadAssets();
  const signedDate = koreanDate(new Date(signedAt).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" }));
  const clauses = contractClauses(terms);
  const row = (label: string, value: string) => (
    <div style={{ display: "flex", fontSize: 19, lineHeight: 1.55, color: ink }}>
      <span style={{ width: 120, color: muted }}>{label}</span>
      <span style={{ flex: 1 }}>{value}</span>
    </div>
  );

  const response = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#fff", padding: "56px 86px 44px", fontFamily: "Pretendard", color: ink }}>
        <div style={{ display: "flex", flexShrink: 0, justifyContent: "center", fontSize: 38, fontWeight: 700, letterSpacing: terms.title.length > 16 ? 0 : 2 }}>{terms.title}</div>
        <div style={{ display: "flex", flexShrink: 0, fontSize: 19, lineHeight: 1.5, marginTop: 22 }}>{contractIntro(terms)}</div>

        <div style={{ display: "flex", flexDirection: "column", flexShrink: 0, marginTop: 8 }}>
          {clauses.map((clause) => (
            <div key={clause.title} style={{ display: "flex", flexDirection: "column", marginTop: 10 }}>
              <div style={{ display: "flex", fontSize: 19, fontWeight: 700 }}>{clause.title}</div>
              {clause.table && (
                <div style={{ display: "flex", flexDirection: "column", marginTop: 6, marginLeft: 20, borderTop: `1px solid ${line}` }}>
                  {clause.table.map((day) => (
                    <div key={day.day} style={{ display: "flex", fontSize: 18, padding: "3px 0", borderBottom: `1px solid ${line}` }}>
                      {scheduleRowLabel(day)}
                    </div>
                  ))}
                </div>
              )}
              {clause.lines.map((text, index) => (
                <div key={index} style={{ display: "flex", fontSize: 18, lineHeight: 1.45, marginLeft: 20, marginTop: 2, color: "#2c2933" }}>
                  <span style={{ whiteSpace: "pre" }}>· </span>
                  {lineParts(text).map((part, i) => (
                    <span key={i} style={{ whiteSpace: "pre-wrap", flexShrink: 1, fontWeight: part.bold ? 700 : 400, color: part.bold ? ink : undefined }}>{part.text}</span>
                  ))}
                </div>
              ))}
            </div>
          ))}
        </div>

        <div style={{ display: "flex", flexShrink: 0, justifyContent: "center", fontSize: 21, fontWeight: 700, marginTop: 24 }}>{signedDate}</div>

        <div style={{ display: "flex", flexShrink: 0, marginTop: 18, gap: 40 }}>
          {/* 사업주 */}
          <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: "18px 22px", border: `1px solid ${line}`, borderRadius: 10 }}>
            <div style={{ display: "flex", fontSize: 21, fontWeight: 700, marginBottom: 8 }}>(사업주)</div>
            {row("사업체명", terms.employer.name)}
            {row("사업자번호", STORE_INFO.businessNumber)}
            {row("전화", terms.employer.phone)}
            {row("주소", terms.employer.address)}
            <div style={{ display: "flex", alignItems: "center", fontSize: 19, marginTop: 4 }}>
              <span style={{ width: 120, color: muted }}>대표자</span>
              <span>{terms.employer.representative}</span>
              <img src={seal} width={84} height={84} style={{ marginLeft: 18 }} alt="" />
            </div>
          </div>
          {/* 근로자 */}
          <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: "18px 22px", border: `1px solid ${line}`, borderRadius: 10 }}>
            <div style={{ display: "flex", fontSize: 21, fontWeight: 700, marginBottom: 8 }}>(근로자)</div>
            {row("생년월일", signer.birthDate)}
            {row("연락처", signer.phone)}
            {row("주소", signer.address)}
            {row("급여 계좌", `${signer.bank} ${signer.accountNumber} (${signer.accountHolder})`)}
            <div style={{ display: "flex", alignItems: "center", fontSize: 19, marginTop: 4 }}>
              <span style={{ width: 120, color: muted }}>성명</span>
              <span>{signer.name}</span>
              <img src={signaturePng} width={190} height={84} style={{ marginLeft: 18, objectFit: "contain" }} alt="" />
            </div>
          </div>
        </div>
        <div style={{ display: "flex", marginTop: "auto", fontSize: 15, color: "#8a8496" }}>
          {`전자서명 완료 · ${new Date(signedAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })} · ${terms.employer.name} 전자 근로계약`}
        </div>
      </div>
    ),
    {
      width: WIDTH,
      height: HEIGHT,
      fonts: [
        { name: "Pretendard", data: regular, weight: 400, style: "normal" },
        { name: "Pretendard", data: bold, weight: 700, style: "normal" },
      ],
    },
  );
  return Buffer.from(await response.arrayBuffer());
}
