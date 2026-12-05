"use client";
import { useState } from "react";
import { Check, CheckCheck, Search, X } from "lucide-react";
import { localDate, type Reservation, reservationStatuses, reservationTypes } from "../lib/site-data";
import { canChangeReservation, changeReservationStatuses, type ReservationAction } from "../lib/reservation-status";
import { updateSite } from "../lib/site-store";
import { EmptyState, Field, type RunAction } from "./admin-ui";

export default function ReservationsPanel({ reservations, run }: { reservations: Reservation[]; run: RunAction }) {
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [mode, setMode] = useState("day");
  const [date, setDate] = useState(localDate);
  const [month, setMonth] = useState(() => localDate().slice(0, 7));
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const dated = reservations.filter((item) => mode === "all" || (mode === "day" ? item.date === date : item.date.startsWith(month)));
  const filtered = dated.filter((item) => (status === "all" || item.status === status) && `${item.name} ${item.phone}`.includes(search.trim())).sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  const stats = [{ title: "예약 팀", value: dated.filter((item) => item.status !== "cancelled").length, suffix: "팀" }, { title: "총 방문 인원", value: dated.filter((item) => item.status !== "cancelled").reduce((sum, item) => sum + item.children + item.adults, 0), suffix: "명" }, { title: "예약 신청", value: dated.filter((item) => item.status === "pending").length, suffix: "건" }, { title: "이용 완료", value: dated.filter((item) => item.status === "completed").length, suffix: "건" }];
  const selectable = filtered.filter(item=>item.status === "pending" || item.status === "confirmed");
  const selected = selectable.filter(item=>selection.has(item.id));
  const allSelected = selectable.length > 0 && selected.length === selectable.length;
  function toggle(id: string, checked: boolean) {
    setSelection(current=>{const next=new Set(current); if(checked) next.add(id); else next.delete(id); return next;});
  }
  function process(items: Reservation[], next: ReservationAction) {
    const ids = items.filter(item=>canChangeReservation(item.status,next)).map(item=>item.id);
    if (!ids.length) return;
    const label = next === "confirmed" ? "예약 확정" : next === "completed" ? "이용 완료" : "예약 취소";
    void run(async () => {
      await updateSite(site=>({...site,reservations:changeReservationStatuses(site.reservations,ids,next)}));
      setSelection(current=>new Set([...current].filter(id=>!ids.includes(id))));
    }, `${ids.length}건을 ${label} 처리했습니다.`);
  }
  function changeStatus(id: string, next: ReservationAction) {
    if (next === "cancelled" && !window.confirm("고객과 통화 및 상의되었습니까?")) return;
    const item = reservations.find(item=>item.id===id);
    if(item) process([item],next);
  }
  return <><div className="admin-stats">{stats.map((stat, index) => <div className={`admin-stat stat-${index}`} key={stat.title}><span>{stat.title}</span><strong>{stat.value}<small>{stat.suffix}</small></strong><p>{mode === "all" ? "전체 예약 기준" : mode === "day" ? `${date} 기준` : `${month} 기준`}</p></div>)}</div><section className="admin-card"><div className="admin-card-heading"><h2>단체 · 파티룸 예약 관리</h2><span className="admin-pill">{filtered.length}건</span></div><div className="admin-filter-bar"><Field label="조회 기준"><select value={mode} onChange={(e) => {setMode(e.target.value);setSelection(new Set());}}><option value="day">일별</option><option value="month">월별</option><option value="all">전체</option></select></Field>{mode === "day" && <Field label="방문 날짜"><input type="date" value={date} onChange={(e) => {setDate(e.target.value);setSelection(new Set());}} /></Field>}{mode === "month" && <Field label="방문 월"><input type="month" value={month} onChange={(e) => {setMonth(e.target.value);setSelection(new Set());}} /></Field>}<Field label="예약 상태"><select value={status} onChange={(e) => {setStatus(e.target.value);setSelection(new Set());}}><option value="all">전체 상태</option>{Object.entries(reservationStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field><Field label="예약자 검색"><span className="admin-search"><Search size={16} /><input value={search} placeholder="이름 또는 연락처" onChange={(e) => {setSearch(e.target.value);setSelection(new Set());}} /></span></Field></div><p className="admin-hint">신청한 예약도 사용자 달력에 표시됩니다. 확정하면 예약 확정으로 바뀌며, 이용 완료 상태는 관리자에서만 확인합니다.</p><div className="reservation-bulk-bar"><label className="reservation-select-all"><input type="checkbox" aria-label="현재 목록 전체 선택" checked={allSelected} disabled={!selectable.length} ref={input=>{if(input)input.indeterminate=selected.length>0&&!allSelected;}} onChange={event=>setSelection(event.target.checked ? new Set(selectable.map(item=>item.id)) : new Set())} />전체 선택 <span>{selected.length}건 선택</span></label><div className="reservation-bulk-actions"><button className="admin-primary" disabled={!selected.some(item=>item.status==="pending")} onClick={()=>process(selected,"confirmed")}><Check size={15}/>선택 확정</button><button className="admin-secondary" disabled={!selected.some(item=>item.status==="confirmed")} onClick={()=>process(selected,"completed")}><CheckCheck size={15}/>선택 이용완료</button></div><div className="reservation-all-actions"><span>현재 조회 목록 전체</span><button className="admin-secondary" disabled={!filtered.some(item=>item.status==="pending")} onClick={()=>process(filtered,"confirmed")}>전체 확정 ({filtered.filter(item=>item.status==="pending").length})</button><button className="admin-secondary" disabled={!filtered.some(item=>item.status==="confirmed")} onClick={()=>process(filtered,"completed")}>전체 이용완료 ({filtered.filter(item=>item.status==="confirmed").length})</button></div></div><div className="admin-reservation-list"><div className="admin-reservation-head"><span>선택</span><span>방문 일정</span><span>예약자</span><span>종류 · 인원</span><span>상태</span><span>관리</span></div>{filtered.map((item) => <article className="admin-reservation-row" key={item.id}><label className="reservation-row-select"><input type="checkbox" aria-label={`${item.name} ${item.date} ${item.time} 예약 선택`} checked={selected.some(selected=>selected.id===item.id)} disabled={item.status === "completed" || item.status === "cancelled"} onChange={event=>toggle(item.id,event.target.checked)} /><span>선택</span></label><div><strong>{item.time}</strong><small>{item.date}</small></div><div><strong>{item.name}</strong><small>{item.phone}</small></div><div><strong>{reservationTypes[item.type]} · {item.children + item.adults}명</strong>{item.type === "party" && item.partyRoom && <small>{item.partyRoom}</small>}<small>어린이 {item.children} · 보호자 {item.adults}</small></div><div><span className={`admin-status ${item.status}`}>{reservationStatuses[item.status]}</span></div><div className="admin-reservation-actions">{item.status === "pending" && <button className="admin-primary" onClick={() => changeStatus(item.id, "confirmed")}><Check size={15} />예약 확정</button>}{item.status === "confirmed" && <button className="admin-secondary" onClick={() => changeStatus(item.id, "completed")}><CheckCheck size={15} />이용 완료</button>}{(item.status === "pending" || item.status === "confirmed") && <button className="admin-secondary reservation-cancel" onClick={()=>changeStatus(item.id,"cancelled")}><X size={15}/>예약 취소</button>}{item.status === "completed" && <span className="admin-complete-label"><CheckCheck size={15} />처리 완료</span>}</div></article>)}</div>{!filtered.length && <EmptyState>조회 조건에 맞는 예약이 없습니다.</EmptyState>}</section></>;
}
