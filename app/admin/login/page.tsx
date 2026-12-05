import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { authConfigured, getAdminSession } from "../../lib/server/admin-auth";
import LoginForm from "./login-form";
import "../admin.css";
export const metadata: Metadata = { title: "관리자 로그인", robots: { index: false, follow: false } };
async function LoginContent() {
  if (await getAdminSession()) redirect("/admin");
  return <LoginForm configured={authConfigured()} />;
}
export default function LoginPage() { return <Suspense fallback={<div className="admin-empty">로그인 화면을 준비하고 있어요…</div>}><LoginContent /></Suspense>; }
