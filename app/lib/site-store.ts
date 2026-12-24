"use client";

import { useEffect, useSyncExternalStore } from "react";
import { defaultSite, type Reservation, type SiteData } from "./site-data";
import type { ReservationAction } from "./reservation-status";

// 사이트 데이터는 서버(API → Supabase)에서 받아 옵니다.
//  - public: 손님 화면. 예약은 연락처 없이 이름 마지막 글자를 가린 목록.
//  - admin : 관리자 화면. 예약 전체(연락처 포함) + 콘텐츠 저장.
type Scope = "public" | "admin";
type Snapshot = { data: SiteData; revision: number; ready: boolean; error: string };
const empty: Snapshot = { data: defaultSite, revision: 0, ready: false, error: "" };

async function errorFrom(response: Response, fallback: string) {
  try {
    const body = await response.json();
    return typeof body?.error === "string" ? body.error : fallback;
  } catch {
    return fallback;
  }
}

function createStore(url: string) {
  let snapshot = empty;
  let loading: Promise<void> | undefined;
  const listeners = new Set<() => void>();
  const emit = (next: Snapshot) => {
    snapshot = next;
    listeners.forEach((listener) => listener());
  };
  async function load() {
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) throw new Error(await errorFrom(response, "정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요."));
      const body = (await response.json()) as { content: Omit<SiteData, "reservations">; revision: number; reservations: Reservation[] };
      emit({ data: { ...body.content, reservations: body.reservations }, revision: body.revision, ready: true, error: "" });
    } catch (error) {
      emit({ ...snapshot, ready: true, error: error instanceof Error ? error.message : "정보를 불러오지 못했습니다." });
    }
  }
  return {
    get: () => snapshot,
    set: emit,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** 처음 한 번만 불러옵니다. */
    ensure: () => (loading ??= load()),
    /** 저장 후 등 최신 상태가 필요할 때 다시 불러옵니다. */
    reload: () => (loading = load()),
  };
}

const stores: Record<Scope, ReturnType<typeof createStore>> = {
  public: createStore("/api/site"),
  admin: createStore("/api/admin/site"),
};

export function useSiteData(scope: Scope = "public") {
  const store = stores[scope];
  const value = useSyncExternalStore(store.subscribe, store.get, () => empty);
  useEffect(() => {
    void store.ensure();
  }, [store]);
  return value;
}

/** 관리자 콘텐츠 저장: 지금 데이터를 바꿔 서버에 저장합니다(예약은 따로 저장). */
export async function updateSite(update: (data: SiteData) => SiteData) {
  const store = stores.admin;
  await store.ensure();
  const current = store.get();
  const next = update(current.data);
  const { reservations: _reservations, ...content } = next;
  void _reservations;
  const response = await fetch("/api/admin/site", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content, expectedRevision: current.revision }),
  });
  if (!response.ok) {
    const message = await errorFrom(response, "저장하지 못했습니다. 다시 시도해 주세요.");
    if (response.status === 409) void store.reload();
    throw new Error(message);
  }
  const { revision } = (await response.json()) as { revision: number };
  store.set({ data: { ...next, reservations: current.data.reservations }, revision, ready: true, error: "" });
  // 서버가 정리한 내용(새 항목 번호 등)으로 맞춥니다.
  void store.reload();
  // 손님 화면 데이터도 새로 받게 합니다(같은 창에서 홈페이지를 보는 경우).
  void stores.public.reload();
}

/** 손님 예약 접수. reservation.id 를 요청 번호로 써서 두 번 눌러도 한 건만 저장됩니다. */
export async function createReservation(reservation: Reservation, consent: boolean) {
  const response = await fetch("/api/reservations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...reservation, requestId: reservation.id, consent }),
  });
  if (!response.ok) {
    const message = await errorFrom(response, "예약을 저장하지 못했습니다. 다시 시도해 주세요.");
    void stores.public.reload(); // 마감 여부가 바뀌었을 수 있어 최신 현황을 다시 받습니다.
    throw new Error(message);
  }
  await stores.public.reload();
}

/** 관리자 예약 상태 변경(확정·이용 완료·취소) */
export async function setReservationStatuses(ids: string[], status: ReservationAction, fullRentalIds: string[] = []) {
  const response = await fetch("/api/admin/reservations", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids, status, fullRentalIds }),
  });
  const failed = !response.ok && (await errorFrom(response, "예약 상태를 바꾸지 못했습니다."));
  await stores.admin.reload();
  void stores.public.reload();
  if (failed) throw new Error(failed);
}

/** 관리자 예약 수정 */
export async function updateReservationDetails(edit: Pick<Reservation, "id" | "date" | "time" | "endTime" | "name" | "phone" | "children" | "adults" | "fullRental">) {
  const response = await fetch("/api/admin/reservations", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(edit) });
  const failed = !response.ok && (await errorFrom(response, "예약을 수정하지 못했습니다."));
  if (failed) throw new Error(failed);
  await stores.admin.reload();
  void stores.public.reload();
}

export function newId() {
  return crypto.randomUUID();
}

async function upload(file: Blob, name: string) {
  const form = new FormData();
  form.append("file", file, name);
  const response = await fetch("/api/admin/media", { method: "POST", body: form });
  if (!response.ok) throw new Error(await errorFrom(response, "파일을 올리지 못했습니다."));
  return ((await response.json()) as { url: string }).url;
}

/** 관리자 사진·영상 등록: 확인 후 서버(Supabase Storage)에 올리고 주소를 돌려줍니다. */
export async function readMedia(file: File, video = false): Promise<string> {
  const accepted = video ? ["video/mp4", "video/webm"] : ["image/jpeg", "image/png", "image/webp", "image/gif"];
  if (!accepted.includes(file.type)) throw new Error(video ? "MP4 또는 WebM 영상을 선택해 주세요." : "JPG, PNG, WebP 또는 GIF 이미지를 선택해 주세요.");
  if (file.size > (video ? 20 : 5) * 1024 * 1024) throw new Error(video ? "영상은 20MB 이하로 등록해 주세요." : "이미지는 5MB 이하로 등록해 주세요.");
  if (!video) {
    const preview = URL.createObjectURL(file);
    try {
      await new Promise<void>((resolve, reject) => {
        const image = new window.Image();
        image.onload = () => resolve();
        image.onerror = () => reject(new Error("열 수 없는 이미지입니다. 다른 파일을 선택해 주세요."));
        image.src = preview;
      });
    } finally {
      URL.revokeObjectURL(preview);
    }
  }
  return upload(file, file.name);
}

// ── 예전 버전에서 이 브라우저(IndexedDB)에만 저장했던 콘텐츠 가져오기 ──
const LEGACY_DB = "worldking-local-admin";

/** 이 브라우저에 예전 콘텐츠가 남아 있으면 돌려줍니다(없으면 undefined). */
export async function readBrowserContent(): Promise<SiteData | undefined> {
  if (typeof indexedDB === "undefined") return undefined;
  if (indexedDB.databases && !(await indexedDB.databases()).some((db) => db.name === LEGACY_DB)) return undefined;
  return new Promise((resolve) => {
    const request = indexedDB.open(LEGACY_DB, 1);
    request.onupgradeneeded = () => request.transaction?.abort(); // 없던 저장소는 만들지 않습니다.
    request.onerror = () => resolve(undefined);
    request.onsuccess = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("site")) return resolve(undefined);
      const get = db.transaction("site").objectStore("site").get("content");
      get.onsuccess = () => resolve(get.result as SiteData | undefined);
      get.onerror = () => resolve(undefined);
    };
  });
}

/** 예전 콘텐츠를 서버로 옮깁니다. 사진(data: 주소)은 먼저 Storage에 올립니다. 예약은 옮기지 않습니다. */
export async function importBrowserContent(legacy: SiteData) {
  const uploaded = new Map<string, string>();
  async function convert(value: unknown): Promise<unknown> {
    if (typeof value === "string" && value.startsWith("data:")) {
      if (!uploaded.has(value)) {
        const blob = await (await fetch(value)).blob();
        const ext = blob.type.split("/")[1] ?? "bin";
        uploaded.set(value, await upload(blob, `imported.${ext}`));
      }
      return uploaded.get(value);
    }
    if (Array.isArray(value)) return Promise.all(value.map(convert));
    if (value && typeof value === "object") {
      const entries = await Promise.all(Object.entries(value).map(async ([key, item]) => [key, await convert(item)] as const));
      return Object.fromEntries(entries);
    }
    return value;
  }
  // 히어로·놀이공간 사진은 이제 코드 고정이므로 소식·이벤트·팝업만 옮깁니다.
  const content = { news: legacy.news ?? [], events: legacy.events ?? [], popups: legacy.popups ?? [] };
  const converted = (await convert(content)) as Omit<SiteData, "reservations">;
  await updateSite((current) => ({ ...current, ...converted }));
}
