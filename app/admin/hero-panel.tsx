"use client";
import { useState } from "react";
import { Save } from "lucide-react";
import { type HeroContent } from "../lib/site-data";
import { updateSite } from "../lib/site-store";
import { Field, MediaUpload, type RunAction } from "./admin-ui";

export default function HeroPanel({ hero, run }: { hero: HeroContent; run: RunAction }) {
  const [draft, setDraft] = useState(hero);
  const [mode, setMode] = useState(hero.video ? "video" : "image");
  const [error, setError] = useState("");
  return <form className="admin-card admin-hero-editor" onSubmit={(event) => { event.preventDefault(); if (!draft.image || !draft.title.trim() || (mode === "video" && !draft.video)) { setError("제목과 배경 파일을 모두 등록해 주세요. 영상 모드에는 영상 파일이 필요합니다."); return; } setError(""); void run(() => updateSite((site) => ({ ...site, hero: { ...draft, video: mode === "video" ? draft.video : "" } })), "메인 히어로를 저장했습니다."); }}><div className="admin-card-heading"><h2>메인 히어로</h2><span className="admin-pill">첫 화면 전체 배경</span></div><div className="admin-form-grid"><div><Field label="배경 종류"><select value={mode} onChange={(e) => setMode(e.target.value)}><option value="image">이미지</option><option value="video">동영상</option></select></Field><MediaUpload value={draft.image} onChange={(image) => setDraft((current) => ({ ...current, image }))} label={mode === "video" ? "영상 커버 이미지 등록" : "배경 이미지 등록"} />{mode === "video" && <MediaUpload video value={draft.video} onChange={(video) => setDraft((current) => ({ ...current, video }))} label="배경 동영상 등록" />}</div><div><Field label="메인 제목 (줄바꿈 가능)"><textarea rows={3} required maxLength={100} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></Field><Field label="소개 문구"><textarea rows={4} maxLength={300} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></Field><Field label="예약 버튼 문구"><input required maxLength={30} value={draft.buttonLabel} onChange={(e) => setDraft({ ...draft, buttonLabel: e.target.value })} /></Field><div className="admin-tip">영상은 음소거·반복 재생됩니다. 재생 전에는 커버 이미지를 표시합니다.</div></div></div>{error && <p className="admin-error" role="alert">{error}</p>}<div className="admin-form-actions"><p className="admin-hint">저장 후 홈페이지에서 확인할 수 있습니다.</p><button className="admin-primary"><Save size={16} />히어로 저장</button></div></form>;
}
