"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ArrowLeftRight, ChevronLeft, ChevronRight } from "lucide-react";

export default function CalendarScroll({ children }: { children: ReactNode }) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ overflow: false, left: false, right: false, offset: 0, width: 100 });

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => {
      const max = element.scrollWidth - element.clientWidth;
      setPosition({ overflow: max > 1, left: element.scrollLeft > 1, right: element.scrollLeft < max - 1, offset: 100 * element.scrollLeft / element.scrollWidth, width: 100 * element.clientWidth / element.scrollWidth });
    };
    const observer = new ResizeObserver(update);
    observer.observe(element);
    if (element.firstElementChild) observer.observe(element.firstElementChild);
    element.addEventListener("scroll", update, { passive: true });
    return () => { observer.disconnect(); element.removeEventListener("scroll", update); };
  }, []);

  function move(direction: number) {
    const element = ref.current;
    if (!element) return;
    element.scrollBy({ left: direction * element.clientWidth * .75, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }

  return <>
    {position.overflow && <div className="calendar-scroll-controls">
      <div className="calendar-swipe-label" id={`${id}-hint`}><ArrowLeftRight size={20} /><span><strong>달력을 좌우로 밀어보세요</strong><small>옆에 있는 날짜도 확인할 수 있어요</small></span></div>
      <div className="calendar-scroll-buttons"><button type="button" aria-label="달력 왼쪽 보기" aria-controls={id} disabled={!position.left} onClick={() => move(-1)}><ChevronLeft size={20} /></button><button type="button" aria-label="달력 오른쪽 보기" aria-controls={id} disabled={!position.right} onClick={() => move(1)}><ChevronRight size={20} /></button></div>
      <div className="calendar-scroll-track" aria-hidden="true"><span style={{ width: `${position.width}%`, left: `${position.offset}%` }} /></div>
    </div>}
    <div className="calendar-scroll-frame">
      <div ref={ref} id={id} className="board-scroll" tabIndex={0} role="region" aria-label="예약 달력" aria-describedby={position.overflow ? `${id}-hint` : undefined}>{children}</div>
      {position.left && <div className="calendar-scroll-edge edge-left" aria-hidden="true"><ChevronLeft size={20} /></div>}
      {position.right && <div className="calendar-scroll-edge edge-right" aria-hidden="true"><ChevronRight size={20} /></div>}
    </div>
  </>;
}
