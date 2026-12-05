"use client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Crown, LockKeyhole } from "lucide-react";
export default function LoginForm({ configured }: { configured: boolean }) {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return <main className="admin-login-page"><section className="admin-login-card"><Link href="/" className="admin-logo"><Crown size={32} fill="currentColor" /><span>WORLD<span>KING</span><small>GIMPO · ADMIN</small></span></Link><div className="login-lock"><LockKeyhole size={26} /></div><span className="eyebrow">WELCOME BACK</span><h1>관리자 로그인</h1><p>월드킹의 즐거운 하루를 준비하는 공간.</p><form onSubmit={async (event) => { event.preventDefault(); if (busy) return; setBusy(true); setError(""); try { const response = await fetch("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password }) }); const result = await response.json(); if (!response.ok) throw new Error(result.error); router.replace("/admin"); router.refresh(); } catch (error) { setError(error instanceof Error ? error.message : "로그인하지 못했습니다. 다시 시도해 주세요."); setBusy(false); } }}><label>아이디<input autoComplete="username" required maxLength={40} value={username} onChange={(e) => setUsername(e.target.value)} placeholder="관리자 아이디" /></label><label>비밀번호<input type="password" autoComplete="current-password" required maxLength={72} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="비밀번호를 입력해 주세요" /></label>{!configured && <div className="admin-error">서버 관리자 설정이 필요합니다. setup-admin 스크립트를 실행해 주세요.</div>}{error && <p className="admin-error" role="alert">{error}</p>}<button type="submit" className="admin-primary" disabled={busy || !configured}>{busy ? "확인 중…" : "로그인"}<ArrowRight size={17} /></button></form><span className="admin-login-note">로그인 상태는 최대 8시간 동안 유지됩니다.</span><Link href="/" className="admin-login-back"><ArrowLeft size={14} />홈페이지로 돌아가기</Link></section></main>;
}
