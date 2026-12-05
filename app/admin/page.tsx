import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { canManageStaff, getAdminSession } from "../lib/server/admin-auth";
import AdminDashboard from "./admin-dashboard";
import "./admin.css";
export const metadata: Metadata = { title: "관리자", robots: { index: false, follow: false } };
async function ProtectedAdmin() {
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");
  return <AdminDashboard canManageStaff={canManageStaff(session)} adminName={session.displayName} roleLabel={session.role === "owner" ? "대표" : "매니저"} />;
}
export default function AdminPage() { return <Suspense fallback={<div className="admin-empty">관리자 인증을 확인하고 있어요…</div>}><ProtectedAdmin /></Suspense>; }
