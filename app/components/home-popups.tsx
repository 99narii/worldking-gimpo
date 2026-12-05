"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { inPeriod, localDate, type PopupItem } from "../lib/site-data";
import { useSiteData } from "../lib/site-store";
import ContentDialog from "./content-dialog";

export default function HomePopups() {
  const { data, ready } = useSiteData();
  const [current, setCurrent] = useState<PopupItem | null>(null);
  const dismissed = useRef(new Set<string>());
  useEffect(() => {
    if (!ready) return;
    const frame = requestAnimationFrame(() => {
      const today = localDate();
      const next = data.popups.find((popup) => {
        if (!inPeriod(popup, today) || dismissed.current.has(popup.id)) return false;
        try { return localStorage.getItem(`worldking-popup-${popup.id}`) !== today; }
        catch { return true; }
      });
      setCurrent(next ?? null);
    });
    return () => cancelAnimationFrame(frame);
  }, [data.popups, ready]);
  function close(hideToday = false) {
    if (!current) return;
    dismissed.current.add(current.id);
    if (hideToday) { try { localStorage.setItem(`worldking-popup-${current.id}`, localDate()); } catch {} }
    const today = localDate();
    setCurrent(data.popups.find((popup) => {
      if (!inPeriod(popup, today) || dismissed.current.has(popup.id)) return false;
      try { return localStorage.getItem(`worldking-popup-${popup.id}`) !== today; }
      catch { return true; }
    }) ?? null);
  }
  if (!current) return null;
  return <ContentDialog key={current.id} title={current.title} close={() => close()}><div className="content-dialog-image"><Image src={current.image} alt={current.title} fill unoptimized sizes="600px" /></div><div className="content-dialog-copy"><span className="eyebrow">HELLO, WORLDKING</span><h2>{current.title}</h2><p>{current.body}</p>{current.link && <Link href={current.link} className="button" onClick={() => close()}>자세히 보기</Link>}</div><div className="popup-bottom"><button onClick={() => close(true)}>오늘 다시 보지 않기</button><button onClick={() => close()}>닫기</button></div></ContentDialog>;
}
