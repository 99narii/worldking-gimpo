"use client";
import { useState } from "react";
import { createReservation, newId, useSiteData } from "../lib/site-store";
import { rooms, type Reservation } from "../lib/site-data";
import RoomTimeline, { durationLabel } from "./room-timeline";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";

import { formatMobilePhone, isValidMobilePhone } from "../lib/reservation-contact";
import { bookedChildren, MAX_ADULTS, MIN_CHILDREN, SLOT_CAPACITY, assertReservationCapacity, roomBusy } from "../lib/reservation-capacity";

function localDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
const hours = ["10", "11", "12", "13", "14", "15", "16", "17"];
const minuteOptions = ["00", "30"];
const slots = hours.flatMap((hour) => minuteOptions.map((minute) => `${hour}:${minute}`));
export default function ReservationForm({
  initialDate = "",
  onBooked,
}: {
  initialDate?: string;
  onBooked: (reservation: Reservation) => void;
}) {
  const { data, ready, error: storageError } = useSiteData();
  const [saving, setSaving] = useState(false);
  const [today] = useState(() => localDate(new Date()));
  const [month, setMonth] = useState(() =>
    initialDate
      ? new Date(Number(initialDate.slice(0, 4)), Number(initialDate.slice(5, 7)) - 1, 1)
      : new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const [date, setDate] = useState(initialDate);
  const [time, setTime] = useState("");
  // 룸 예약은 시작~종료 시간을 막대에서 고릅니다.
  const [endTime, setEndTime] = useState("");
  const [hour, setHour] = useState("");
  const [kind, setKind] = useState("");
  const [partyRoom, setPartyRoom] = useState("");
  const [kidsInput, setKidsInput] = useState("");
  const kids = Number(kidsInput);
  const [adultsInput, setAdultsInput] = useState("");
  const adults = Number(adultsInput);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [phoneTouched, setPhoneTouched] = useState(false);
  const phoneError = !phone
    ? "휴대폰 번호를 입력해 주세요."
    : !isValidMobilePhone(phone)
      ? "올바른 휴대폰 번호를 입력해 주세요. (예: 010-1234-5678)"
      : "";
  const kidsError =
    kidsInput === ""
      ? "어린이 인원을 입력해 주세요."
      : kids > 200
        ? "200명 초과 예약은 매장에 문의해 주세요."
        : !/^[0-9]+$/.test(kidsInput) || !Number.isInteger(kids) || kids < MIN_CHILDREN
          ? `어린이 인원은 ${MIN_CHILDREN}~200명 사이의 숫자로 입력해 주세요.`
          : "";
  // 보호자는 1명 이상, 100명 미만(최대 99명)
  const adultsError =
    adultsInput === ""
      ? "보호자 인원을 입력해 주세요."
      : !/^[0-9]+$/.test(adultsInput) || adults < 1 || adults > MAX_ADULTS
        ? `보호자 인원은 1~${MAX_ADULTS}명 사이의 숫자로 입력해 주세요.`
        : "";
  const availableSlots = slots.map((slot) => ({ time: slot, booked: bookedChildren(data.reservations, date, slot) }));
  const isRoom = kind === "룸 예약";
  const isFull = (slot: string) => (availableSlots.find((item) => item.time === slot)?.booked ?? 0) >= SLOT_CAPACITY;
  const hourFull = (value: string) => minuteOptions.every((minute) => isFull(`${value}:${minute}`));
  const timeAvailable = isRoom
    ? !!date && !!time && !!endTime && !roomBusy(data.reservations, date, partyRoom, time, endTime)
    : !!date && !!time && slots.includes(time) && !isFull(time);
  const resetTime = () => {
    setHour("");
    setTime("");
    setEndTime("");
  };
  const firstDay = month.getDay();
  const lastDay = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const dateLabel = date ? `${Number(date.split("-")[1])}월 ${Number(date.split("-")[2])}일` : "날짜를 선택해 주세요";
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !ready) return;
    if (storageError) {
      setError(storageError);
      return;
    }
    if (!kind) {
      setError("예약 종류를 선택해 주세요.");
      return;
    }
    if (!date || !time) {
      setError("방문 날짜와 시간을 모두 선택해 주세요.");
      return;
    }
    if (isRoom && !rooms.some((room) => room === partyRoom)) {
      setError("룸을 선택해 주세요.");
      return;
    }
    if (adultsError) {
      setError(adultsError);
      return;
    }
    if (kidsError) {
      setError(kidsError);
      return;
    }
    if (!timeAvailable) {
      setError("선택한 시간의 예약이 마감되었습니다. 다른 시간을 선택해 주세요.");
      return;
    }
    if (!name.trim()) {
      setError("예약자 이름(단체명)을 입력해 주세요.");
      return;
    }
    if (name.trim().length > 20) {
      setError("예약자 이름(단체명)은 20자 이내로 입력해 주세요.");
      return;
    }
    if (phoneError) {
      setPhoneTouched(true);
      setError(phoneError);
      return;
    }
    if (!consent) {
      setError("개인정보 수집 및 이용 동의를 확인해 주세요.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const reservation: Reservation = {
        id: newId(),
        date,
        time,
        name: name.trim(),
        phone,
        children: kids,
        adults,
        type: isRoom ? "party" : "group",
        ...(isRoom ? { partyRoom, endTime } : {}),
        status: "pending",
      };
      // 화면에서 먼저 확인하고, 서버(DB)에서 잠금을 걸고 한 번 더 확인합니다.
      assertReservationCapacity(data.reservations, reservation);
      await createReservation(reservation, consent);
      onBooked(reservation);
    } catch (error) {
      setError(error instanceof Error ? error.message : "저장하지 못했습니다. 다시 시도해 주세요.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <form onSubmit={submit} className="booking-layout">
        <div>
          <section className="booking-panel">
            <h2>
              <span className="step-number">01</span> 어떤 하루를 보내고 싶으세요?
            </h2>
            <div className="booking-types">
              {["단체 예약", "룸 예약"].map((item) => (
                <button
                  type="button"
                  key={item}
                  className={`choice ${kind === item ? "active" : ""}`}
                  aria-pressed={kind === item}
                  onClick={() => {
                    setKind(item);
                    setPartyRoom("");
                    resetTime();
                    setError("");
                  }}
                >
                  {item}
                </button>
              ))}
            </div>
            {isRoom && (
              <div className="party-room-field step-reveal">
                <span className="field-label">룸 선택</span>
                <div className="room-choices" role="group" aria-label="룸 선택">
                  {rooms.map((room) => (
                    <button
                      type="button"
                      key={room}
                      className={`choice ${partyRoom === room ? "active" : ""}`}
                      aria-pressed={partyRoom === room}
                      onClick={() => {
                        setPartyRoom(room);
                        resetTime();
                        setError("");
                      }}
                    >
                      {room}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
          {kind && (!isRoom || partyRoom) && (
            <section className="booking-panel step-reveal">
              <h2>
                <span className="step-number">02</span> 날짜와 시간을 골라 주세요
              </h2>
              <div className="calendar-toolbar">
                <button
                  type="button"
                  aria-label="이전 달"
                  disabled={localDate(month).slice(0, 7) <= today.slice(0, 7)}
                  onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
                >
                  <ChevronLeft size={18} />
                </button>
                <strong aria-live="polite">
                  {month.getFullYear()}년 {month.getMonth() + 1}월
                </strong>
                <button type="button" aria-label="다음 달" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>
                  <ChevronRight size={18} />
                </button>
              </div>
              <div className="calendar">
                {["일", "월", "화", "수", "목", "금", "토"].map((day) => (
                  <span key={day} className="weekday">
                    {day}
                  </span>
                ))}
                {Array.from({ length: firstDay }, (_, i) => (
                  <span key={`empty-${i}`} />
                ))}
                {Array.from({ length: lastDay }, (_, i) => {
                  const value = localDate(new Date(month.getFullYear(), month.getMonth(), i + 1));
                  return (
                    <button
                      type="button"
                      key={value}
                      className={`day ${date === value ? "selected" : ""}`}
                      disabled={value < today}
                      aria-label={`${month.getMonth() + 1}월 ${i + 1}일`}
                      aria-pressed={date === value}
                      onClick={() => {
                        setDate(value);
                        resetTime();
                        setError("");
                      }}
                    >
                      {i + 1}
                    </button>
                  );
                })}
              </div>
              {date && isRoom && (
                <div className="step-reveal">
                  <span className="field-label">{partyRoom} 이용 시간</span>
                  <RoomTimeline
                    reservations={data.reservations}
                    date={date}
                    room={partyRoom}
                    start={time}
                    end={endTime}
                    disabled={!ready || !!storageError}
                    onChange={(start, end) => {
                      setTime(start);
                      setEndTime(end);
                      setError("");
                    }}
                  />
                </div>
              )}
              {date && !isRoom && (
                <div className="step-reveal">
                  <span className="field-label">방문 시간</span>
                  <p className="slot-help">
                    2시간 이용 · 어린이 예약 인원 기준
                    <br />
                    선택한 시작 시간에 이용 중인 어린이가 200명 이상이면 마감됩니다.
                  </p>
                  <div className="time-slots">
                    {hours.map((value) => {
                      const disabled = !ready || !!storageError || hourFull(value);
                      return (
                        <button
                          key={value}
                          type="button"
                          disabled={disabled}
                          className={`choice ${hour === value && !disabled ? "active" : ""}`}
                          aria-pressed={hour === value && !disabled}
                          onClick={() => {
                            setHour(value);
                            setTime("");
                            setError("");
                          }}
                        >
                          <span>{Number(value)}시</span>
                          {(!ready || hourFull(value)) && <small>{!ready ? "확인 중" : "예약 마감"}</small>}
                        </button>
                      );
                    })}
                  </div>
                  {hour && (
                    <div className="minute-slots step-reveal" role="group" aria-label={`${Number(hour)}시 세부 시간`}>
                      {minuteOptions.map((minute) => {
                        const slot = `${hour}:${minute}`;
                        const disabled = !ready || !!storageError || isFull(slot);
                        return (
                          <button
                            key={slot}
                            type="button"
                            disabled={disabled}
                            className={`choice ${time === slot && !disabled ? "active" : ""}`}
                            aria-pressed={time === slot && !disabled}
                            onClick={() => {
                              setTime(slot);
                              setError("");
                            }}
                          >
                            <span>{slot}</span>
                            {isFull(slot) && <small>예약 마감</small>}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {time && !timeAvailable && (
                    <p className="slot-error" role="alert">
                      선택한 시간의 예약이 마감되었습니다. 다른 시간을 선택해 주세요.
                    </p>
                  )}
                </div>
              )}
            </section>
          )}
          {kind && timeAvailable && (
            <section className="booking-panel step-reveal">
              <h2>
                <span className="step-number">03</span> 함께 오는 가족을 알려 주세요
              </h2>
              <div className="field-row">
                <label>
                  <span className="field-label">어린이</span>
                  <span className="guest-number">
                    <input
                      aria-label="어린이 인원"
                      aria-describedby="kids-count-hint"
                      aria-invalid={!!kidsError}
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]+"
                      required
                      value={kidsInput}
                      ref={(input) => {
                        input?.setCustomValidity(kidsError);
                      }}
                      onChange={(event) => {
                        if (/^[0-9]*$/.test(event.target.value)) {
                          setKidsInput(Number(event.target.value) > 200 ? "200" : event.target.value);
                          setError("");
                        }
                      }}
                    />
                    <span aria-hidden="true">명</span>
                  </span>
                  <small id="kids-count-hint" className={`guest-count-hint${kidsError ? " guest-count-error" : ""}`} aria-live="polite">
                    {kidsError || `${MIN_CHILDREN}~200명까지 입력 가능하며, 초과 예약은 매장에 문의해 주세요.`}
                  </small>
                </label>
                <label>
                  <span className="field-label">보호자</span>
                  <span className="guest-number">
                    <input
                      aria-label="보호자 인원"
                      aria-describedby="adults-count-hint"
                      aria-invalid={!!adultsError}
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]+"
                      required
                      value={adultsInput}
                      ref={(input) => {
                        input?.setCustomValidity(adultsError);
                      }}
                      onChange={(event) => {
                        if (/^[0-9]*$/.test(event.target.value)) {
                          setAdultsInput(Number(event.target.value) > MAX_ADULTS ? String(MAX_ADULTS) : event.target.value);
                          setError("");
                        }
                      }}
                    />
                    <span aria-hidden="true">명</span>
                  </span>
                  <small id="adults-count-hint" className={`guest-count-hint${adultsError ? " guest-count-error" : ""}`} aria-live="polite">
                    {adultsError || `1~${MAX_ADULTS}명까지 입력 가능해요.`}
                  </small>
                </label>
              </div>
              <div className="field-row">
                <label>
                  <span className="field-label">예약자 이름(단체명)</span>
                  <input
                    required
                    maxLength={20}
                    value={name}
                    onChange={(e) => setName(e.target.value.slice(0, 20))}
                    placeholder="성함 또는 단체명 (20자 이내)"
                    autoComplete="name"
                  />
                </label>
                <label>
                  <span className="field-label">휴대폰 번호</span>
                  <input
                    required
                    type="tel"
                    inputMode="numeric"
                    value={phone}
                    onChange={(e) => {
                      setPhone(formatMobilePhone(e.target.value));
                      setError("");
                    }}
                    onBlur={() => setPhoneTouched(true)}
                    onInvalid={() => setPhoneTouched(true)}
                    ref={(input) => {
                      input?.setCustomValidity(phoneError);
                    }}
                    aria-invalid={phoneTouched && !!phoneError}
                    aria-describedby="phone-hint"
                    placeholder="010-1234-5678"
                    autoComplete="tel"
                  />
                  <small
                    id="phone-hint"
                    className={`guest-count-hint${phoneTouched && phoneError ? " guest-count-error" : ""}`}
                    aria-live="polite"
                  >
                    {phoneTouched && phoneError ? phoneError : "숫자만 입력하면 하이픈(-)이 자동으로 표시됩니다."}
                  </small>
                </label>
              </div>
              <label className="consent">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} required />
                <span>[필수] 개인정보 수집 및 이용 동의</span>
              </label>
            </section>
          )}
        </div>
        <aside className="booking-summary">
          <span className="eyebrow">YOUR HAPPY DAY</span>
          <h2>설레는 하루, 한눈에</h2>
          <div className="summary-row">
            <span>예약 종류</span>
            <strong>{kind || "종류를 선택해 주세요"}</strong>
          </div>
          {isRoom && (
            <div className="summary-row">
              <span>선택한 룸</span>
              <strong>{partyRoom || "룸을 선택해 주세요"}</strong>
            </div>
          )}
          <div className="summary-row">
            <span>방문 날짜</span>
            <strong>{dateLabel}</strong>
          </div>
          <div className="summary-row">
            <span>방문 시간</span>
            <strong>{!timeAvailable ? "시간을 선택해 주세요" : isRoom ? `${time} – ${endTime} (${durationLabel(time, endTime)})` : time}</strong>
          </div>
          <div className="summary-row">
            <span>방문 인원</span>
            <strong>
              어린이 {kidsInput || "—"}명 · 보호자 {adultsInput || "—"}명
            </strong>
          </div>
          <hr />
          <p>예약 종류와 방문 일정, 인원을 확인해 주세요.</p>
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
          <button className="button button-coral" type="submit" disabled={saving || !ready || !!storageError || (!!time && !timeAvailable)}>
            {saving ? "저장 중…" : "예약 하기"}
            <ArrowRight size={17} />
          </button>
        </aside>
      </form>
    </>
  );
}
