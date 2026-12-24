import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { buildContractTerms, CONTRACT_LINK_DAYS, CONTRACT_MAX_FAILURES, type ContractSigner, type ContractTerms } from "../contract";
import type { Staff } from "../staff";
import { renderContractImage } from "./contract-image";
import { getStaff } from "./staff-repository";
import { getSupabase, hasSupabase } from "./supabase";

/** 링크가 쓸 수 없을 때 손님(직원)에게 보여 줄 문구 */
export const REISSUE = "계약서 재발급을 요청하세요.";
export class ContractError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
export const termsHash = (terms: ContractTerms) => sha256(JSON.stringify(terms));
// 2026-12 주소에 "맥스타워"를 넣기 전 계약서. 주소 표기만 바뀐 것이라 같은 근무 조건으로 봅니다.
const LEGACY_ADDRESS = "경기도 김포시 김포한강9로75번길 38, B2";
const LEGACY_WORKPLACE = "월드킹 김포점 (경기도 김포시 김포한강9로75번길 38, B2)";
/** 저장된 해시가 지금 조건(또는 주소 표기만 다른 예전 조건)과 같은지 */
export const sameTerms = (hash: string, terms: ContractTerms) =>
  hash === termsHash(terms) || hash === termsHash({ ...terms, employer: { ...terms.employer, address: LEGACY_ADDRESS }, workplace: LEGACY_WORKPLACE });
const compact = (value: string) => value.replace(/\s+/g, "");
const digits = (value: string) => value.replace(/\D/g, "");
function secret() {
  const value = process.env.WORLDKING_SESSION_SECRET;
  if (!value || value.length < 32) throw new Error("세션 설정이 필요합니다.");
  return value;
}
function requireSupabase() {
  if (!hasSupabase()) throw new ContractError("전자 근로계약서는 Supabase 연결 후 사용할 수 있어요.", 503);
  return getSupabase();
}

type LinkRow = { id: string; staff_id: string; terms_hash: string; expires_at: string; failed_attempts: number; used_at: string | null; revoked_at: string | null; created_at: string };
async function staffById(id: string): Promise<Staff | undefined> {
  return (await getStaff()).find((person) => person.id === id);
}
const linkUsable = (link: LinkRow) => !link.used_at && !link.revoked_at && new Date(link.expires_at) > new Date() && link.failed_attempts < CONTRACT_MAX_FAILURES;

// ── 관리자: 링크 발급·취소·상태 ──
export async function issueContractLink(person: Staff, actorId: string) {
  const db = requireSupabase();
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + CONTRACT_LINK_DAYS * 86_400_000).toISOString();
  const { error } = await db.rpc("issue_contract_link", {
    p_staff_id: person.id, p_token_hash: sha256(token), p_terms_hash: termsHash(buildContractTerms(person)), p_expires_at: expires, p_actor: actorId,
  });
  if (error) throw new ContractError("서명 링크를 만들지 못했어요. Supabase에 schema.sql 적용 여부를 확인해 주세요.", 503);
  return { token, expiresAt: expires };
}
export async function revokeContractLinks(staffId: string) {
  const { error } = await requireSupabase().from("contract_links").update({ revoked_at: new Date().toISOString() }).eq("staff_id", staffId).is("used_at", null).is("revoked_at", null);
  if (error) throw new ContractError("링크를 취소하지 못했어요.", 503);
}

/** 직원 상세용: 링크 상태 + 서명한 계약서 목록(임시 열람 주소) */
export async function contractOverview(person: Staff) {
  const db = requireSupabase();
  const [links, contracts] = await Promise.all([
    db.from("contract_links").select("id, staff_id, terms_hash, expires_at, failed_attempts, used_at, revoked_at, created_at").eq("staff_id", person.id).order("created_at", { ascending: false }).limit(1),
    db.from("staff_contracts").select("id, terms_hash, image_path, signed_at").eq("staff_id", person.id).order("signed_at", { ascending: false }),
  ]);
  if (links.error || contracts.error) throw new ContractError("계약서 정보를 불러오지 못했어요. Supabase에 schema.sql 적용 여부를 확인해 주세요.", 503);
  const current = buildContractTerms(person);
  const link = (links.data as LinkRow[])[0];
  const signed = await Promise.all(
    (contracts.data ?? []).map(async (row) => {
      const { data } = await db.storage.from("contracts").createSignedUrl(row.image_path, 300, { download: `근로계약서_${person.name}_${row.signed_at.slice(0, 10)}.png` });
      const { data: view } = await db.storage.from("contracts").createSignedUrl(row.image_path, 300);
      return { id: row.id as string, signedAt: row.signed_at as string, viewUrl: view?.signedUrl ?? "", downloadUrl: data?.signedUrl ?? "", matchesCurrent: sameTerms(row.terms_hash, current) };
    }),
  );
  return {
    link: link
      ? {
          createdAt: link.created_at,
          expiresAt: link.expires_at,
          state: link.used_at ? "used" : link.revoked_at ? "revoked" : link.failed_attempts >= CONTRACT_MAX_FAILURES ? "locked" : new Date(link.expires_at) <= new Date() ? "expired" : !sameTerms(link.terms_hash, current) ? "outdated" : "active",
        }
      : null,
    contracts: signed,
    // 마지막 서명 이후 근무 조건이 바뀌었으면 재계약 필요
    needsRenewal: signed.length > 0 && !signed[0].matchesCurrent,
  };
}

// ── 직원: 링크 확인 → 이름·연락처 확인 → 서명 ──
async function usableLink(token: string) {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) throw new ContractError(REISSUE, 410);
  const { data, error } = await requireSupabase().from("contract_links").select("id, staff_id, terms_hash, expires_at, failed_attempts, used_at, revoked_at, created_at").eq("token_hash", sha256(token)).maybeSingle();
  if (error) throw new ContractError("잠시 후 다시 시도해 주세요.", 503);
  const link = data as LinkRow | null;
  if (!link || !linkUsable(link)) throw new ContractError(REISSUE, 410);
  const person = await staffById(link.staff_id);
  if (!person) throw new ContractError(REISSUE, 410);
  const terms = buildContractTerms(person);
  // 링크 발급 후 근무 조건이 바뀌었으면 새 링크가 필요합니다.
  if (!sameTerms(link.terms_hash, terms)) throw new ContractError(REISSUE, 410);
  return { link, person, terms };
}

/** 링크가 아직 쓸 수 있는지만 확인(첫 화면) */
export async function checkLink(token: string) {
  await usableLink(token);
}

const COOKIE = "worldking_contract";
const VERIFY_SECONDS = 30 * 60;
const sign = (value: string) => createHmac("sha256", secret()).update(`contract:${value}`).digest("base64url");

/** 이름·연락처 확인. 틀리면 실패 횟수를 올리고, 5회면 잠깁니다. 맞으면 30분짜리 확인 쿠키. */
export async function verifyContractSigner(token: string, name: string, phone: string) {
  const { link, person, terms } = await usableLink(token);
  if (!name.trim() || compact(name) !== compact(person.name) || !digits(phone) || digits(phone) !== digits(person.phone)) {
    const failures = link.failed_attempts + 1;
    await requireSupabase().from("contract_links").update({ failed_attempts: failures }).eq("id", link.id);
    if (failures >= CONTRACT_MAX_FAILURES) throw new ContractError(REISSUE, 410);
    throw new ContractError(`이름 또는 연락처가 일치하지 않아요. (남은 시도 ${CONTRACT_MAX_FAILURES - failures}회)`, 401);
  }
  const payload = `${link.id}.${Math.floor(Date.now() / 1000) + VERIFY_SECONDS}`;
  (await cookies()).set(COOKIE, `${payload}.${sign(payload)}`, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: VERIFY_SECONDS });
  return { terms, person };
}
async function verifiedLinkId() {
  const value = (await cookies()).get(COOKIE)?.value ?? "";
  const [id, expires, signature, extra] = value.split(".");
  if (!id || !expires || !signature || extra) return null;
  const expected = Buffer.from(sign(`${id}.${expires}`));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given) || Number(expires) < Date.now() / 1000) return null;
  return id;
}

const PNG = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/;
/** 서명 제출 → 계약서 이미지 생성·보관 → 직원 정보 반영. 성공하면 이미지(data URL)를 돌려줍니다. */
export async function submitContract(token: string, signer: Omit<ContractSigner, "phone">, signaturePng: string, consent: { content: boolean; privacy: boolean }, userAgent: string) {
  const { link, person, terms } = await usableLink(token);
  if ((await verifiedLinkId()) !== link.id) throw new ContractError("본인 확인 시간이 지났어요. 이름과 연락처를 다시 입력해 주세요.", 401);
  if (!consent.content) throw new ContractError("계약서 내용을 확인했다고 체크해 주세요.");
  if (!consent.privacy) throw new ContractError("개인정보 수집·이용에 동의해 주세요.");
  if (compact(signer.name) !== compact(person.name)) throw new ContractError("서명자 이름이 계약서의 근로자 이름과 달라요.");
  if (!/^\d{6}$/.test(signer.birthDate)) throw new ContractError("생년월일 6자리를 입력해 주세요. (예: 991231)");
  if (!signer.bank.trim() || signer.bank.length > 20) throw new ContractError("은행명을 입력해 주세요.");
  if (!/^[0-9-]{4,30}$/.test(signer.accountNumber)) throw new ContractError("계좌번호는 숫자와 하이픈(-)으로 입력해 주세요.");
  if (!signer.accountHolder.trim() || signer.accountHolder.length > 30) throw new ContractError("예금주를 입력해 주세요.");
  if (!signer.address.trim() || signer.address.length > 200) throw new ContractError("주소를 입력해 주세요.");
  const match = PNG.exec(signaturePng);
  const signatureBytes = match ? Buffer.from(match[1], "base64") : null;
  if (!signatureBytes || signatureBytes.length < 200 || signatureBytes.length > 400_000 || signatureBytes.subarray(1, 4).toString() !== "PNG") throw new ContractError("서명을 해 주세요.");

  const signedAt = new Date().toISOString();
  const fullSigner: ContractSigner = { ...signer, phone: person.phone };
  const image = await renderContractImage(terms, fullSigner, signaturePng, signedAt);
  const db = requireSupabase();
  const base = `${person.id}/${signedAt.replace(/[:.]/g, "-")}`;
  const bucket = db.storage.from("contracts");
  const [imageUpload, signatureUpload] = await Promise.all([
    bucket.upload(`${base}-contract.png`, image, { contentType: "image/png", upsert: false }),
    bucket.upload(`${base}-signature.png`, signatureBytes, { contentType: "image/png", upsert: false }),
  ]);
  if (imageUpload.error || signatureUpload.error) {
    await bucket.remove([`${base}-contract.png`, `${base}-signature.png`]);
    throw new ContractError("계약서를 저장하지 못했어요. 잠시 후 다시 제출해 주세요.", 503);
  }
  const { error } = await db.rpc("sign_staff_contract", {
    p_link_id: link.id, p_terms: terms, p_terms_hash: link.terms_hash, p_signer_name: signer.name, p_birth_date: signer.birthDate, p_bank: signer.bank,
    p_account_number: signer.accountNumber, p_account_holder: signer.accountHolder, p_address: signer.address,
    p_image_path: `${base}-contract.png`, p_signature_path: `${base}-signature.png`, p_user_agent: userAgent,
  });
  if (error) {
    // 같은 링크로 동시에 제출했거나 그사이 무효가 된 경우: 올린 파일을 지우고 재발급 안내
    await bucket.remove([`${base}-contract.png`, `${base}-signature.png`]);
    throw new ContractError(error.code === "P0001" ? REISSUE : "계약서를 저장하지 못했어요. 잠시 후 다시 제출해 주세요.", error.code === "P0001" ? 410 : 503);
  }
  (await cookies()).set(COOKIE, "", { httpOnly: true, sameSite: "strict", path: "/", maxAge: 0 });
  return { image: `data:image/png;base64,${image.toString("base64")}`, fileName: `근로계약서_${person.name}_${signedAt.slice(0, 10)}.png` };
}
