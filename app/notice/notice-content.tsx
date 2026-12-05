"use client";
import Image from "next/image";
import { useState } from "react";
import { ArrowUpRight, Pin } from "lucide-react";
import { inPeriod, localDate } from "../lib/site-data";
import { useSiteData } from "../lib/site-store";
import ContentDialog from "../components/content-dialog";

export default function NoticeContent() {
  const { data } = useSiteData();
  const [today] = useState(localDate);
  const [selected, setSelected] = useState<string | null>(null);
  const events = data.events.filter((event) => inPeriod(event, today));
  const current = events.find((event) => event.id === selected);
  const news = data.news.filter((item) => item.enabled).sort((a, b) => Number(b.pinned) - Number(a.pinned));
  return <>
    <section className="public-events" aria-labelledby="events-heading"><div className="public-content-heading"><div><span className="eyebrow">SPECIAL EVENTS</span><h2 id="events-heading">이벤트</h2><p>함께하면 더 즐거운 이벤트를 만나 보세요.</p></div><span>EVENTS</span></div><div className="public-event-grid">{events.map((event, index) => <button className="public-event-card" key={event.id} onClick={() => setSelected(event.id)} aria-haspopup="dialog"><span className="public-event-image"><Image src={event.image} alt={event.title} fill unoptimized sizes="(max-width: 640px) 50vw, 25vw" /><span className="public-event-number">0{index + 1}</span><span className="public-event-arrow"><ArrowUpRight size={19} /></span></span><strong>{event.title}</strong><small>{event.start || event.end ? `${event.start || "상시"} ~ ${event.end || "별도 안내 시까지"}` : "자세히 보기"}</small></button>)}</div>{!events.length && <p className="public-empty">새로운 이벤트를 준비하고 있어요.</p>}</section>
    <section className="public-news"><div className="public-content-heading"><div><span className="eyebrow">WHAT’S NEW</span><h2>반가운 소식을 전해요</h2><p>월드킹의 새로운 이야기와 이용 안내.</p></div></div>{news.map((item) => <details className={`notice-item ${item.pinned ? "is-pinned" : ""}`} key={item.id}><summary><span className="soft-tag">{item.pinned ? <><Pin size={12} />공지</> : "소식"}</span><span>{item.title}<small>{item.date}</small></span></summary><div className="notice-body" style={{ whiteSpace: "pre-wrap" }}>{item.body}</div></details>)}{!news.length && <p className="public-empty">등록된 소식이 없습니다.</p>}</section>
    {current && <ContentDialog title={current.title} close={() => setSelected(null)}><div className="content-dialog-image"><Image src={current.image} alt={current.title} fill unoptimized sizes="600px" /></div><div className="content-dialog-copy"><span className="eyebrow">WORLDKING EVENT</span><h2>{current.title}</h2><p>{current.body}</p></div></ContentDialog>}
  </>;
}
