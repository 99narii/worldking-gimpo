"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CalendarDays, ChevronLeft, ChevronRight, Info, Users, X } from "lucide-react";
import ReservationForm from "./reservation-form";
import CalendarScroll from "./calendar-scroll";

import { useSiteData } from "../lib/site-store";
import { reservationTypes as typeLabels, roomNameOf, timeLabel } from "../lib/site-data";

function maskName(name: string) {
  const letters = Array.from(name.trim());
  return letters.length ? `${letters.slice(0, -1).join("")}*` : "";
}

function publicStatus(status: string) {
  return status === "pending" ? "예약 신청" : "예약 확정";
}

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export default function ReservationCalendar() {
  const { data } = useSiteData();
  function reservationsForDate(date: Date) {
    return data.reservations.filter((reservation) => reservation.date === dateKey(date) && reservation.status !== "cancelled").sort((a, b) => a.time.localeCompare(b.time));
  }
  const [today] = useState(() => new Date());
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selected, setSelected] = useState<Date | null>(null);
  const [bookingDate, setBookingDate] = useState<string | null>(null);
  const [booked, setBooked] = useState<{ date: string; time: string } | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const calendarRef = useRef<HTMLElement>(null);
  const todayKey = dateKey(today);
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cellCount = Math.ceil((month.getDay() + daysInMonth) / 7) * 7;
  const selectedReservations = selected ? reservationsForDate(selected) : [];
  const selectedLabel = selected?.toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday: "long" });
  const selectedIsPast = selected ? dateKey(selected) < todayKey : false;

  useEffect(() => {
    if (!selected) return;
    const dialog = dialogRef.current;
    const previousOverflow = document.body.style.overflow;
    dialog?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      dialog?.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [selected]);

  useEffect(() => {
    if (bookingDate || !booked) return;
    const frame = requestAnimationFrame(() => {
      calendarRef.current?.focus({ preventScroll: true });
      const cell = calendarRef.current?.querySelector<HTMLElement>(`[data-date="${booked.date}"]`);
      const scroller = calendarRef.current?.querySelector<HTMLElement>(".board-scroll");
      if (cell && scroller) {
        scroller.scrollLeft += cell.getBoundingClientRect().left - scroller.getBoundingClientRect().left - (scroller.clientWidth - cell.clientWidth) / 2;
      }
      window.scrollTo({ top: 0, behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [bookingDate, booked]);

  function changeMonth(offset: number) {
    setMonth(new Date(month.getFullYear(), month.getMonth() + offset, 1));
  }

  if (bookingDate) {
    return <div className="calendar-booking-view">
      <button className="calendar-back" onClick={() => {
        setBookingDate(null);
        requestAnimationFrame(() => calendarRef.current?.focus());
      }}><ArrowLeft size={17} /> 예약 현황으로 돌아가기</button>
      <ReservationForm key={bookingDate} initialDate={bookingDate} onBooked={(reservation) => {
        const [year, month] = reservation.date.split("-").map(Number);
        setMonth(new Date(year, month - 1, 1));
        setBooked({ date: reservation.date, time: timeLabel(reservation) });
        setSelected(null);
        setBookingDate(null);
      }} />
    </div>;
  }

  return <>
    {booked && <div className="booking-saved-notice" role="status"><CalendarDays size={19} /><span><strong>예약 신청 내역이 저장되었습니다.</strong><span>{Number(booked.date.slice(5,7))}월 {Number(booked.date.slice(8))}일 {booked.time} · 예약 신청</span></span><button type="button" aria-label="예약 신청 안내 닫기" onClick={() => setBooked(null)}><X size={18} /></button></div>}

    <section className="reservation-board" aria-label="월별 예약 현황" ref={calendarRef} tabIndex={-1}>
      <div className="board-toolbar">
        <div className="board-month">
          <span className="board-icon"><CalendarDays size={23} /></span>
          <h2 aria-live="polite">{month.getFullYear()}년 <strong>{month.getMonth() + 1}월</strong></h2>
          
        </div>
        <div className="board-controls">
          <button className="board-today" onClick={() => setMonth(new Date(today.getFullYear(), today.getMonth(), 1))}>이번 달</button>
          <button aria-label="이전 달" onClick={() => changeMonth(-1)}><ChevronLeft size={19} /></button>
          <button aria-label="다음 달" onClick={() => changeMonth(1)}><ChevronRight size={19} /></button>
        </div>
      </div>
      <div className="board-description"><p>날짜를 선택하면 상세 내역을 확인할 수 있어요.</p><div className="board-legend">{Object.entries(typeLabels).filter(([type])=>type!=="visit").map(([type, label]) => <span key={type}><i className={type} />{label}</span>)}</div></div>
      <CalendarScroll>
        <div className="board-grid">
          {["일", "월", "화", "수", "목", "금", "토"].map((day, index) => <div key={day} className={`board-weekday ${index === 0 ? "sunday" : index === 6 ? "saturday" : ""}`}>{day}</div>)}
          {Array.from({ length: cellCount }, (_, index) => {
            const day = index - month.getDay() + 1;
            if (day < 1 || day > daysInMonth) return <div key={index} className="board-day board-day-empty" aria-hidden="true" />;
            const date = new Date(month.getFullYear(), month.getMonth(), day);
            const key = dateKey(date);
            const reservations = reservationsForDate(date);
            const isToday = key === todayKey;
            return <button
              key={index}
              className={`board-day ${isToday ? "is-today" : ""} ${key < todayKey ? "is-past" : ""} ${booked?.date === key ? "is-booked" : ""}`}
              aria-label={`${month.getMonth() + 1}월 ${day}일, 예약 ${reservations.length}건 상세 보기`}
              aria-haspopup="dialog"
              data-date={key}
              onClick={() => setSelected(date)}
            >
              <span className="board-day-heading"><span className={`board-day-number ${index % 7 === 0 ? "sunday" : index % 7 === 6 ? "saturday" : ""}`}>{day}</span>{isToday && <span className="today-label">오늘</span>}</span>
              <span className="board-entries">{reservations.slice(0, 2).map((reservation) => <span key={reservation.id} className={`board-entry ${reservation.type}${reservation.fullRental ? " is-rental" : ""}`}><span className="board-entry-name">{reservation.fullRental && <b className="board-rental">전체 대관</b>}{reservation.time}:{maskName(reservation.name)}({reservation.children}명)</span><span className={`booking-state ${reservation.status === "pending" ? "is-pending" : "is-confirmed"}`}>{publicStatus(reservation.status)}</span></span>)}
                {reservations.length >= 3 && <span className="board-more">… <span>+{reservations.length - 2}건</span></span>}
              </span>
            </button>;
          })}
        </div>
      </CalendarScroll>
      <div className="board-footer"><span><Info size={14} /> 인원은 어린이 인원입니다.</span><span>3건 이상은 날짜를 눌러 전체 내역 확인</span></div>
    </section>
    <div className="calendar-help"><CalendarDays size={21} /><div><strong>원하는 날짜에 예약해 보세요</strong><p>날짜 선택 → 예약 상세 확인 → 예약하기</p></div></div>
    <dialog ref={dialogRef} className="reservation-dialog" aria-labelledby="day-dialog-title" onCancel={() => setSelected(null)} onClose={() => setSelected(null)} onClick={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
      <div className="day-dialog-content">
        <div className="day-dialog-header"><div><span className="eyebrow">YOUR HAPPY DAY</span><h2 id="day-dialog-title">{selectedLabel}</h2></div><button autoFocus className="dialog-close" aria-label="예약 상세 닫기" onClick={() => setSelected(null)}><X size={21} /></button></div>
        <div className="day-dialog-summary"><span><CalendarDays size={16} /> 예약 <strong>{selectedReservations.length}건</strong></span><span><Users size={16} /> 어린이 총 <strong>{selectedReservations.reduce((sum, reservation) => sum + reservation.children, 0)}명</strong></span></div>
        <div className="day-reservation-list">
          {selectedReservations.length ? selectedReservations.map((reservation) => <article className="day-reservation" key={reservation.id}><time>{timeLabel(reservation)}</time><div><h3>{maskName(reservation.name)}<span>({reservation.children}명)</span></h3><p>어린이 {reservation.children}명{reservation.type === "party" && reservation.partyRoom ? ` · ${roomNameOf(reservation.partyRoom)}` : ""}</p></div><div className="day-reservation-badges">{reservation.fullRental && <span className="reservation-type rental">전체 대관</span>}<span className={`reservation-type ${reservation.type}`}>{typeLabels[reservation.type]}</span><span className={`booking-state ${reservation.status === "pending" ? "is-pending" : "is-confirmed"}`}>{publicStatus(reservation.status)}</span></div></article>) : <div className="day-empty"><CalendarDays size={35} /><h3>등록된 예약 내역이 없어요</h3><p>이 날짜에 우리 가족의 하루를 계획해 보세요.</p></div>}
        </div>
        {!selectedIsPast && <div className="day-dialog-footer"><p>선택한 날짜로 예약 화면이 이어집니다.</p><button className="button button-coral" onClick={() => {
          if (!selected || selectedIsPast) return;
          setBooked(null);
          setBookingDate(dateKey(selected));
          setSelected(null);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}>이 날짜로 예약하기<ArrowRight size={18} /></button></div>}
      </div>
    </dialog>
  </>;
}
