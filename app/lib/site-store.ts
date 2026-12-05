"use client";

import { useEffect, useSyncExternalStore } from "react";
import { defaultSite, initialData, type SiteData } from "./site-data";

type Snapshot = { data: SiteData; ready: boolean; error: string };
const serverSnapshot: Snapshot = { data: defaultSite, ready: false, error: "" };
let snapshot = serverSnapshot;
let initialized: Promise<void> | undefined;
let database: Promise<IDBDatabase> | undefined;
let channel: BroadcastChannel | undefined;
const listeners = new Set<() => void>();
function emit(next: Snapshot) { snapshot = next; listeners.forEach((listener) => listener()); }
function subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
function openDatabase() {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("worldking-local-admin", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("site");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error("브라우저 저장소를 열 수 없습니다. 저장소 사용 설정을 확인해 주세요."));
  });
  return database;
}
async function readData() {
  const db = await openDatabase();
  return new Promise<SiteData | undefined>((resolve, reject) => {
    const request = db.transaction("site").objectStore("site").get("content");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function transact(update: (data: SiteData) => SiteData) {
  const db = await openDatabase();
  return new Promise<SiteData>((resolve, reject) => {
    const transaction = db.transaction("site", "readwrite");
    const store = transaction.objectStore("site");
    const request = store.get("content");
    let next: SiteData;
    request.onsuccess = () => {
      try { next = update(request.result ?? initialData()); store.put(next, "content"); }
      catch (error) { transaction.abort(); reject(error); }
    };
    transaction.oncomplete = () => resolve(next);
    transaction.onerror = () => reject(new Error("저장에 실패했습니다. 브라우저 저장 공간을 확인해 주세요."));
    transaction.onabort = () => reject(new Error("변경 내용을 저장하지 못했습니다. 다시 시도해 주세요."));
  });
}
function initialize() {
  initialized ??= (async () => {
    try {
      const data = await transact((current) => ({
        ...current,
        news: current.news.map((item) => {
          if (item.id !== "welcome" && item.id !== "booking-guide") return item;
          return {
            ...item,
            title: item.title.replace("월드킹 홈페이지를 준비하고 있어요!", "월드킹에 오신 것을 환영합니다!").replace("방문 · 단체 · 파티룸 예약 안내", "단체 · 파티룸 예약 안내"),
            body: item.body.replace("\n\n현재 홈페이지는 로컬 미리보기입니다. 운영 시간과 요금은 정식 오픈 시 안내합니다.", "").replace("\n현재는 이 브라우저에만 저장되는 체험 기능이며 실제 매장 예약이나 알림톡은 발송되지 않습니다.", ""),
          };
        }),
      }));
      emit({ data, ready: true, error: "" });
      if (typeof BroadcastChannel !== "undefined") {
        channel = new BroadcastChannel("worldking-content");
        channel.onmessage = () => { void readData().then((fresh) => { if (fresh) emit({ data: fresh, ready: true, error: "" }); }).catch(() => {}); };
      }
    } catch (error) {
      emit({ ...snapshot, ready: true, error: error instanceof Error ? error.message : "브라우저 저장소를 사용할 수 없습니다." });
    }
  })();
  return initialized;
}
export function useSiteData() {
  const value = useSyncExternalStore(subscribe, () => snapshot, () => serverSnapshot);
  useEffect(() => { void initialize(); }, []);
  return value;
}
export async function updateSite(update: (data: SiteData) => SiteData) {
  await initialize();
  const data = await transact(update);
  emit({ data, ready: true, error: "" });
  channel?.postMessage("updated");
}
export function newId() { return crypto.randomUUID(); }

export async function readMedia(file: File, video = false): Promise<string> {
  const accepted = video ? ["video/mp4", "video/webm"] : ["image/jpeg", "image/png", "image/webp", "image/gif"];
  if (!accepted.includes(file.type)) throw new Error(video ? "MP4 또는 WebM 영상을 선택해 주세요." : "JPG, PNG, WebP 또는 GIF 이미지를 선택해 주세요.");
  if (file.size > (video ? 20 : 5) * 1024 * 1024) throw new Error(video ? "영상은 20MB 이하로 등록해 주세요." : "이미지는 5MB 이하로 등록해 주세요.");
  const src = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("파일을 읽지 못했습니다."));
    reader.readAsDataURL(file);
  });
  if (!video) await new Promise<void>((resolve, reject) => {
    const image = new window.Image();
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("열 수 없는 이미지입니다. 다른 파일을 선택해 주세요."));
    image.src = src;
  });
  return src;
}
