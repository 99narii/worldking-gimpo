"use client";
import { useState } from "react";
import { Check, CheckCheck, Pencil, Search, X } from "lucide-react";
import { localDate, type Reservation, reservationStatuses, reservationTypes, roomNameOf, timeLabel } from "../lib/site-data";
import { canChangeReservation, type ReservationAction } from "../lib/reservation-status";
import { setReservationStatuses } from "../lib/site-store";
import { EmptyState, Field, type RunAction } from "./admin-ui";
import ReservationEditDialog from "./reservation-edit-dialog";

export default function ReservationsPanel({ reservations, run }: { reservations: Reservation[]; run: RunAction }) {
  const [selection, setSelection] = useState<Set<string>>(new Set());
  // 기본은 날짜 선택 없이 들어온 예약 전체. 날짜를 고르면 그날만 보여 줍니다.
  const [date, setDate] = useState("");
  // 맨 위 종류 탭: 전체 / 단체 / 룸. 아래 상태 카드 숫자와 목록 모두 이 기준을 따릅니다.
  const [kind, setKind] = useState<"all" | "group" | "party">("all");
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  // 확정 전 단체 예약 중 "전체 대관"으로 체크한 예약. 확정할 때 함께 저장됩니다.
  const [rental, setRental] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<Reservation | null>(null);
  const dated = reservations.filter((item) => (!date || item.date === date) && (kind === "all" || (kind === "party" ? item.type === "party" : item.type !== "party")));
  const filtered = dated.filter((item) => (status === "all" || item.status === status) && `${item.name} ${item.phone}`.includes(search.trim())).sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  // 상단 상태 카드: 누르면 그 상태만 보기, 한 번 더 누르면 전체로.
  const statusCards = (["pending", "confirmed", "completed", "cancelled"] as const).map((key) => ({ key, title: key === "cancelled" ? "예약 취소" : reservationStatuses[key], value: dated.filter((item) => item.status === key).length }));
  const pickStatus = (key: string) => { setStatus((current) => (current === key ? "all" : key)); setSelection(new Set()); };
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
      await setReservationStatuses(ids, next, next === "confirmed" ? ids.filter((id) => rental.has(id)) : []);
      setSelection(current=>new Set([...current].filter(id=>!ids.includes(id))));
    }, `${ids.length}건을 ${label} 처리했습니다.${next === "confirmed" && ids.some((id) => rental.has(id)) ? " (전체 대관 포함)" : ""}`);
  }
  function changeStatus(id: string, next: ReservationAction) {
    if (next === "cancelled" && !window.confirm("고객과 통화 및 상의되었습니까?")) return;
    const item = reservations.find(item=>item.id===id);
    if(item) process([item],next);
  }
  const kindTabs = [{ key: "all", label: "전체 예약" }, { key: "group", label: "단체 예약" }, { key: "party", label: "파티룸 예약" }] as const;
  return <><div className="reservation-kind-tabs" role="tablist" aria-label="예약 종류">{kindTabs.map((tab) => <button type="button" role="tab" key={tab.key} aria-selected={kind === tab.key} className={kind === tab.key ? "is-active" : ""} onClick={() => { setKind(tab.key); setSelection(new Set()); }}>{tab.label}<small>{reservations.filter((item) => (!date || item.date === date) && (tab.key === "all" || (tab.key === "party" ? item.type === "party" : item.type !== "party"))).length}</small></button>)}</div><div className="admin-stats reservation-status-cards" role="group" aria-label="예약 상태별 보기">{statusCards.map((card) => <button type="button" className={`admin-stat status-card ${card.key} ${status === card.key ? "is-active" : ""}`} key={card.key} aria-pressed={status === card.key} onClick={() => pickStatus(card.key)}><span>{card.title}</span><strong>{card.value}<small>건</small></strong><p>{status === card.key ? "선택됨 · 다시 누르면 전체" : date ? `${date} 기준` : "전체 예약 기준"}</p></button>)}</div><section className="admin-card"><div className="admin-card-heading"><h2>단체 · 파티룸 예약 관리</h2><span className="admin-pill">{filtered.length}건</span></div><div className="admin-filter-bar"><Field label="방문 날짜"><span className="reservation-date-filter"><input type="date" value={date} aria-label="방문 날짜로 보기 (비우면 전체)" onChange={(e) => {setDate(e.target.value);setSelection(new Set());}} />{date ? <button type="button" className="admin-secondary" onClick={() => {setDate("");setSelection(new Set());}}>전체 보기</button> : <button type="button" className="admin-secondary" onClick={() => {setDate(localDate());setSelection(new Set());}}>오늘</button>}</span></Field><Field label="예약 상태"><select value={status} onChange={(e) => {setStatus(e.target.value);setSelection(new Set());}}><option value="all">전체 상태</option>{Object.entries(reservationStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field><Field label="예약자 검색"><span className="admin-search"><Search size={16} /><input value={search} placeholder="이름 또는 연락처" onChange={(e) => {setSearch(e.target.value);setSelection(new Set());}} /></span></Field></div><p className="admin-hint">신청한 예약도 사용자 달력에 표시됩니다. 확정하면 예약 확정으로 바뀌며, 이용 완료 상태는 관리자에서만 확인합니다.</p><div className="reservation-bulk-bar"><label className="reservation-select-all"><input type="checkbox" aria-label="현재 목록 전체 선택" checked={allSelected} disabled={!selectable.length} ref={input=>{if(input)input.indeterminate=selected.length>0&&!allSelected;}} onChange={event=>setSelection(event.target.checked ? new Set(selectable.map(item=>item.id)) : new Set())} />전체 선택 <span>{selected.length}건 선택</span></label><div className="reservation-bulk-actions"><button className="admin-primary" disabled={!selected.some(item=>item.status==="pending")} onClick={()=>process(selected,"confirmed")}><Check size={15}/>선택 확정</button><button className="admin-secondary" disabled={!selected.some(item=>item.status==="confirmed")} onClick={()=>process(selected,"completed")}><CheckCheck size={15}/>선택 이용완료</button></div><div className="reservation-all-actions"><span>현재 조회 목록 전체</span><button className="admin-secondary" disabled={!filtered.some(item=>item.status==="pending")} onClick={()=>process(filtered,"confirmed")}>전체 확정 ({filtered.filter(item=>item.status==="pending").length})</button><button className="admin-secondary" disabled={!filtered.some(item=>item.status==="confirmed")} onClick={()=>process(filtered,"completed")}>전체 이용완료 ({filtered.filter(item=>item.status==="confirmed").length})</button></div></div><div className="admin-reservation-list"><div className="admin-reservation-head"><span>선택</span><span>방문 일정</span><span>예약자</span><span>종류 · 인원</span><span>상태</span><span>관리</span></div>{filtered.map((item) => <article className="admin-reservation-row" key={item.id}><label className="reservation-row-select"><input type="checkbox" aria-label={`${item.name} ${item.date} ${item.time} 예약 선택`} checked={selected.some(selected=>selected.id===item.id)} disabled={item.status === "completed" || item.status === "cancelled"} onChange={event=>toggle(item.id,event.target.checked)} /><span>선택</span></label><div><strong>{timeLabel(item)}</strong><small>{item.date}</small></div><div><strong>{item.name}</strong><small>{item.phone}</small></div><div><strong>{reservationTypes[item.type]} · 어린이 {item.children}명</strong>{item.fullRental && <span className="reservation-rental-badge">전체 대관</span>}{item.type === "party" && item.partyRoom && <small>{roomNameOf(item.partyRoom)}</small>}</div><div><span className={`admin-status ${item.status}`}>{reservationStatuses[item.status]}</span></div><div className="admin-reservation-actions">{item.status === "pending" && item.type === "group" && <label className="reservation-rental-check"><input type="checkbox" checked={rental.has(item.id)} onChange={(event) => setRental((current) => { const next = new Set(current); if (event.target.checked) next.add(item.id); else next.delete(item.id); return next; })} />전체 대관</label>}{item.status === "pending" && <button className="admin-primary" onClick={() => changeStatus(item.id, "confirmed")}><Check size={15} />예약 확정</button>}{item.status === "confirmed" && <button className="admin-secondary" onClick={() => changeStatus(item.id, "completed")}><CheckCheck size={15} />이용 완료</button>}{(item.status === "pending" || item.status === "confirmed") && <button className="admin-secondary" onClick={() => setEditing(item)}><Pencil size={14} />수정</button>}{(item.status === "pending" || item.status === "confirmed") && <button className="admin-secondary reservation-cancel" onClick={()=>changeStatus(item.id,"cancelled")}><X size={15}/>예약 취소</button>}{item.status === "completed" && <span className="admin-complete-label"><CheckCheck size={15} />처리 완료</span>}</div></article>)}</div>{!filtered.length && <EmptyState>조회 조건에 맞는 예약이 없습니다.</EmptyState>}</section>{editing && <ReservationEditDialog reservation={editing} onClose={() => setEditing(null)} onSaved={(message) => { setEditing(null); void run(async () => {}, message); }} />}</>;
}
