"use client";
import Image from "next/image";
import { useId, useState } from "react";
import { ArrowDown, ArrowUp, ImagePlus, Trash2 } from "lucide-react";
import { readMedia } from "../lib/site-store";

export type RunAction = (action: () => Promise<void>, message?: string) => Promise<void>;
export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="admin-field"><span>{label}</span>{children}</label>;
}
export function MediaUpload({ value, onChange, video = false, label = "이미지 등록" }: { value: string; onChange: (value: string) => void; video?: boolean; label?: string }) {
  const id = useId();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  return <div className="admin-media-upload">
    {value && (video ? <video src={value} controls className="admin-upload-preview" /> : <div className="admin-upload-preview"><Image src={value} alt="등록 이미지 미리보기" fill unoptimized sizes="400px" /></div>)}
    <label htmlFor={id} className="admin-upload-button"><ImagePlus size={19} /><strong>{loading ? "파일 확인 중…" : label}</strong><span>{video ? "MP4 · WebM / 최대 20MB" : "JPG · PNG · WebP · GIF / 최대 5MB"}</span></label>
    <input id={id} className="admin-file-input" type="file" accept={video ? "video/mp4,video/webm" : "image/jpeg,image/png,image/webp,image/gif"} disabled={loading} onChange={async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      setLoading(true); setError("");
      try { onChange(await readMedia(file, video)); }
      catch (error) { setError(error instanceof Error ? error.message : "등록에 실패했습니다."); }
      finally { setLoading(false); event.target.value = ""; }
    }} />
    {error && <p className="admin-error" role="alert">{error}</p>}
  </div>;
}
export function OrderButtons({ index, count, move, remove }: { index: number; count: number; move: (direction: number) => void; remove?: () => void }) {
  return <div className="admin-order-buttons"><button type="button" aria-label="위로 이동" disabled={index === 0} onClick={() => move(-1)}><ArrowUp size={16} /></button><button type="button" aria-label="아래로 이동" disabled={index === count - 1} onClick={() => move(1)}><ArrowDown size={16} /></button>{remove && <button type="button" aria-label="삭제" className="danger" onClick={remove}><Trash2 size={16} /></button>}</div>;
}
export function moveItem<T>(items: T[], index: number, direction: number) {
  const next = [...items]; const target = index + direction;
  if (target < 0 || target >= next.length) return next;
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}
export function EmptyState({ children }: { children: React.ReactNode }) { return <div className="admin-empty">{children}</div>; }
