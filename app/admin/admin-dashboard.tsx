"use client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import { History, ChartNoAxesCombined, Wallet, UserCheck, Users, LogOut, Bell, CalendarDays, CheckCircle2, Crown, ExternalLink, Image as ImageIcon, LayoutTemplate, Megaphone, ShieldCheck } from "lucide-react";
import { useSiteData } from "../lib/site-store";
import PublicationsPanel from "./publications-panel";
import ReservationsPanel from "./reservations-panel";
import SalesPanel from "./sales-panel";
import AttendancePanel from "./attendance-panel";
import LegacyImport from "./legacy-import";
import AuditDialog from "./audit-dialog";
import type { AuditCategory } from "../lib/audit-describe";
import StaffPanel from "./staff-panel";
import PayrollPanel from "./payroll-panel";

const tabs = [
  { id: "sales", label: "매출 · 정산", icon: ChartNoAxesCombined, title: "매일의 매출을 한눈에 확인해요", description: "일일 매출을 기록하고 주·월·요일·연도별 흐름을 살펴보세요." },
  { id: "staff", label: "직원 관리", icon: Users, title: "함께 일하는 동료를 관리해요", description: "직원 연락처, 고정 근무 요일·시간, 급여 계좌와 신고 유형을 관리합니다." }, { id: "attendance", label: "근태 관리", icon: UserCheck, title: "함께 일하는 사람들의 하루", description: "날짜별로 직원 출퇴근을 표에 한 번에 입력하고 월별 근무시간을 확인합니다." }, { id: "payroll", label: "급여", icon: Wallet, title: "한 달의 수고에 보답해요", description: "근태로 계산한 급여를 확인·수정해 지급 완료로 저장하면 직원 스케줄 페이지에 급여명세서가 보여요." }, { id: "reservations", label: "예약 관리", icon: CalendarDays, title: "오늘도, 즐거운 하루를 준비해요", description: "방문 일정을 확인하고 예약을 승인해 주세요." },
  { id: "popups", label: "팝업 관리", icon: LayoutTemplate, title: "꼭 전하고 싶은 이야기", description: "방문 고객에게 보여 줄 팝업과 노출 기간을 관리합니다." },
  { id: "events", label: "이벤트 관리", icon: ImageIcon, title: "특별한 즐거움을 전해요", description: "소식 페이지 상단의 정사각형 이벤트 이미지를 관리합니다." },
  { id: "news", label: "소식 관리", icon: Megaphone, title: "월드킹의 새로운 소식을 전해요", description: "소식을 등록하고 중요한 안내를 상단에 고정합니다." },
] as const;
type Tab = typeof tabs[number]["id"];
// 직원 관리·급여는 대표(owner)만. 근태 관리는 매니저도 보되 급여·금액은 숨깁니다. 서버 API도 같은 기준으로 막혀 있습니다.
const STAFF_TABS: readonly string[] = ["staff", "payroll"];
export default function AdminDashboard({ canManageStaff, adminName, roleLabel }: { canManageStaff: boolean; adminName: string; roleLabel: string }) {
  const visibleTabs = canManageStaff ? tabs : tabs.filter((item) => !STAFF_TABS.includes(item.id));
  const router = useRouter();
  const { data, ready, error, revision } = useSiteData("admin");
  const [tab, setTab] = useState<Tab>("reservations");
  const [busy, setBusy] = useState(false);
  // 변경 기록 팝업(대표만). 지금 메뉴에 맞는 종류로 열립니다.
  const [auditOpen, setAuditOpen] = useState(false);
  const auditType: AuditCategory | "" =
    tab === "sales" ? "sales" : tab === "attendance" ? "attendance" : tab === "reservations" ? "reservations" : tab === "staff" ? "staff" : tab === "payroll" ? "payroll" : tab === "news" || tab === "events" || tab === "popups" ? "content" : "";
  const [feedback, setFeedback] = useState<{ message: string; error: boolean } | null>(null);
  const current = tabs.find((item) => item.id === tab)!;
  async function run(action: () => Promise<void>, message = "변경 내용을 저장했습니다.") {
    setBusy(true); setFeedback(null);
    try {
      const session = await fetch("/api/admin/session", { cache: "no-store" });
      if (!session.ok) { router.replace("/admin/login"); router.refresh(); return; }
      await action(); setFeedback({ message, error: false }); }
    catch (error) { setFeedback({ message: error instanceof Error ? error.message : "저장하지 못했습니다. 다시 시도해 주세요.", error: true }); }
    finally { setBusy(false); }
  }
  return <div className="admin-app"><aside className="admin-sidebar"><Link href="/" className="admin-logo"><Crown size={29} fill="currentColor" /><span>WORLD<span>KING</span><small>GIMPO · ADMIN</small></span></Link><div className="admin-sidebar-label">WORKSPACE</div><nav aria-label="관리자 메뉴">{visibleTabs.map((item) => <button className={tab === item.id ? "active" : ""} key={item.id} onClick={() => { setTab(item.id); setFeedback(null); }} disabled={busy} aria-current={tab === item.id ? "page" : undefined}><item.icon size={19} /><span>{item.label}</span>{item.id === "reservations" && <small>{data.reservations.filter((reservation) => reservation.status === "pending").length}</small>}</button>)}</nav><div className="admin-sidebar-bottom"><div className="admin-user"><span className="admin-avatar" aria-hidden="true">{adminName.slice(0, 1)}</span><span><strong>{adminName}</strong><small>{roleLabel}</small></span></div><ShieldCheck size={22} /><strong>월드킹 김포점</strong><span>행복한 하루를 만드는 관리 공간</span><Link href="/" target="_blank">홈페이지 보기 <ExternalLink size={14} /></Link></div></aside><div className="admin-main"><header className="admin-topbar"><span>관리자 <i>/</i> <strong>{current.label}</strong></span><div><span className="admin-topbar-user" title={`${adminName} (${roleLabel})`}><span className="admin-avatar" aria-hidden="true">{adminName.slice(0, 1)}</span><span>{adminName}<em>{roleLabel}</em></span></span>{canManageStaff && <button type="button" className="admin-audit-button" onClick={() => setAuditOpen(true)}><History size={16} /><span>변경 기록</span></button>}<Bell size={18} /><button className="admin-logout" onClick={async () => {
        const response = await fetch("/api/admin/logout", { method: "POST" });
        if (response.ok) { router.replace("/admin/login"); router.refresh(); }
        else setFeedback({ message: "로그아웃하지 못했습니다. 다시 시도해 주세요.", error: true });
      }}><LogOut size={15} /><span>로그아웃</span></button></div></header><main className="admin-content"><div className="admin-page-heading"><div><span className="eyebrow">WORLDKING MANAGEMENT</span><h1>{current.title}</h1><p>{current.description}</p></div><Link className="admin-secondary" href={tab === "news" || tab === "events" ? "/notice" : tab === "reservations" ? "/reservation" : "/"} target="_blank">화면 보기 <ExternalLink size={15} /></Link></div><LegacyImport revision={revision} ready={ready && !error} run={run} />{feedback && <div className={`admin-feedback ${feedback.error ? "is-error" : ""}`} role={feedback.error ? "alert" : "status"}><CheckCircle2 size={18} />{feedback.message}<button aria-label="알림 닫기" onClick={() => setFeedback(null)}>×</button></div>}{error && <div role="alert" className="admin-error">{error}</div>}{!ready ? <div className="admin-card admin-empty" role="status">관리 데이터를 불러오고 있어요…</div> : <fieldset className="admin-workspace" disabled={busy || !!error} aria-busy={busy}>{tab === "sales" && <SalesPanel />}{tab === "attendance" && <AttendancePanel canSeePay={canManageStaff} />}{canManageStaff && tab === "staff" && <StaffPanel />}{canManageStaff && tab === "payroll" && <PayrollPanel />}{tab === "reservations" && <ReservationsPanel reservations={data.reservations} run={run} />}{(tab === "news" || tab === "events" || tab === "popups") && <PublicationsPanel key={tab} kind={tab} site={data} run={run} />}</fieldset>}{canManageStaff && auditOpen && <AuditDialog initialType={auditType} onClose={() => setAuditOpen(false)} />}<footer className="admin-footer">WORLDKING GIMPO <span>아이의 즐거운 하루를 함께 만듭니다.</span></footer></main></div></div>;
}
