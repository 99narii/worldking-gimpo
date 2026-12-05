"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUpRight, Pause, Play } from "lucide-react";

import { HERO } from "../lib/site-data";

export default function Hero() {
  // 메인 이미지·문구는 코드 고정(app/lib/site-data.ts 의 HERO)
  const heroMedia = HERO;
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePlayback = () => {
      if (preference.matches) video.pause();
      else video.play().catch(() => {});
    };
    updatePlayback();
    preference.addEventListener("change", updatePlayback);
    return () => preference.removeEventListener("change", updatePlayback);
  }, [heroMedia.video]);

  return <section className="media-hero" id="about" aria-label="월드킹 김포점 소개">
    <div className="hero-media" aria-hidden="true">
      <Image src={heroMedia.image} alt="" fill unoptimized preload sizes="100vw" className="hero-background" />
      {heroMedia.video && <video
        key={heroMedia.video}
        ref={videoRef}
        src={heroMedia.video}
        poster={heroMedia.image}
        className="hero-background"
        muted
        loop
        playsInline
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => { if (videoRef.current) videoRef.current.hidden = true; setPlaying(false); }}
      />}
    </div>
    <div className="hero-shade" />
    <div className="container media-hero-content">
      <span className="media-hero-location">WORLDKING <span>GIMPO</span> <i /> 김포점</span>
      <h1 style={{ whiteSpace: "pre-line" }}>{heroMedia.title}</h1>
      <p style={{ whiteSpace: "pre-line" }}>{heroMedia.description}</p>
      <Link href="/reservation" className="button button-coral">{heroMedia.buttonLabel} <ArrowUpRight size={20} /></Link>
    </div>
    <div className="container media-hero-bottom">
      <Link href="#spaces" className="media-scroll"><span>SCROLL TO EXPLORE</span><ArrowDown size={19} /></Link>
      <span className="media-hero-caption">PLAY BIG, DREAM BIGGER</span>
      {heroMedia.video && <button className="hero-playback" aria-label={playing ? "배경 영상 일시정지" : "배경 영상 재생"} onClick={() => {
        if (playing) videoRef.current?.pause();
        else videoRef.current?.play().catch(() => {});
      }}>{playing ? <Pause size={17} /> : <Play size={17} />}</button>}
    </div>
  </section>;
}
