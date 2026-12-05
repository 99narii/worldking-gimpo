import "server-only";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { defaultSite, type EventItem, type NewsItem, type PopupItem, type SiteData } from "../site-data";
import { getSupabase, hasSupabase } from "./supabase";

/** 관리자가 편집하는 콘텐츠 = 소식·이벤트·팝업 (Supabase: notices / events / popups 표) */
export type SiteContent = Omit<SiteData, "reservations">;
export type ContentState = { content: SiteContent; revision: number };
export class ContentConflict extends Error {}

const directory = join(process.cwd(), ".local-data");
const path = join(directory, "site-content.json");
let queue: Promise<unknown> = Promise.resolve();

const defaults = (): SiteContent => ({ news: structuredClone(defaultSite.news), events: structuredClone(defaultSite.events), popups: structuredClone(defaultSite.popups) });

async function readLocal(): Promise<ContentState> {
  if (process.env.NODE_ENV === "production") throw new Error("운영 환경에서는 Supabase 연결이 필요합니다.");
  try {
    const saved = JSON.parse(await readFile(path, "utf8")) as ContentState;
    return { content: { ...defaults(), ...saved.content }, revision: saved.revision };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { content: defaults(), revision: 0 };
    throw error;
  }
}

type NoticeRow = { id: string; title: string; body: string; pinned: boolean; enabled: boolean; posted_on: string };
type EventRow = { id: string; title: string; body: string; image_url: string; enabled: boolean; starts_on: string | null; ends_on: string | null };
type PopupRow = EventRow & { link_url: string };

export async function getContent(): Promise<ContentState> {
  if (!hasSupabase()) {
    await queue;
    return readLocal();
  }
  const db = getSupabase();
  const [revision, notices, events, popups] = await Promise.all([
    db.from("content_revision").select("revision").eq("id", 1).maybeSingle(),
    db.from("notices").select("id, title, body, pinned, enabled, posted_on").order("sort_order"),
    db.from("events").select("id, title, body, image_url, enabled, starts_on, ends_on").order("sort_order"),
    db.from("popups").select("id, title, body, image_url, link_url, enabled, starts_on, ends_on").order("sort_order"),
  ]);
  if (revision.error || notices.error || events.error || popups.error) {
    throw new Error("소식·이벤트·팝업을 불러오지 못했습니다. Supabase에 schema.sql 적용 여부를 확인해 주세요.");
  }
  const current = revision.data?.revision ?? 0;
  // 한 번도 저장하지 않았으면 기본 소식·이벤트를 보여 줍니다.
  if (current === 0) return { content: defaults(), revision: 0 };
  return {
    revision: current,
    content: {
      news: (notices.data as NoticeRow[]).map((row): NewsItem => ({ id: row.id, title: row.title, body: row.body, pinned: row.pinned, enabled: row.enabled, date: row.posted_on })),
      events: (events.data as EventRow[]).map((row): EventItem => ({ id: row.id, title: row.title, body: row.body, image: row.image_url, enabled: row.enabled, start: row.starts_on ?? "", end: row.ends_on ?? "" })),
      popups: (popups.data as PopupRow[]).map((row): PopupItem => ({ id: row.id, title: row.title, body: row.body, image: row.image_url, link: row.link_url, enabled: row.enabled, start: row.starts_on ?? "", end: row.ends_on ?? "" })),
    },
  };
}

const conflictMessage = "다른 창에서 먼저 저장했어요. 새로고침한 뒤 다시 수정해 주세요.";

/** 저장하고 새 revision을 돌려줍니다. */
export async function saveContent(content: SiteContent, expectedRevision: number, actorId: string): Promise<number> {
  if (hasSupabase()) {
    const { data, error } = await getSupabase().rpc("save_site_content", {
      p_news: content.news, p_events: content.events, p_popups: content.popups, p_expected_revision: expectedRevision, p_actor: actorId,
    });
    if (error?.code === "40001") throw new ContentConflict(conflictMessage);
    if (error) throw new Error("저장하지 못했습니다. 입력값과 Supabase 연결을 확인해 주세요.");
    return data as number;
  }
  const operation = queue.then(async () => {
    const current = await readLocal();
    if (current.revision !== expectedRevision) throw new ContentConflict(conflictMessage);
    const next = { content, revision: current.revision + 1 };
    await mkdir(directory, { recursive: true });
    const temporary = `${path}.${randomUUID()}.tmp`;
    await writeFile(temporary, JSON.stringify(next), { mode: 0o600 });
    await rename(temporary, path);
    return next.revision;
  });
  queue = operation.catch(() => {});
  return operation;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^(\d{4}-\d{2}-\d{2})?$/;
const text = (value: unknown, max: number) => String(value ?? "").slice(0, max);
const id = (value: unknown) => (typeof value === "string" && UUID.test(value) ? value : randomUUID());
const date = (value: unknown) => {
  const result = String(value ?? "");
  if (!DATE.test(result)) throw new Error("날짜 형식을 확인해 주세요.");
  return result;
};
const list = (value: unknown) => {
  if (!Array.isArray(value) || value.length > 200) throw new Error("콘텐츠 형식이 올바르지 않습니다.");
  return value as Record<string, unknown>[];
};
const title = (value: unknown) => {
  const result = text(value, 100).trim();
  if (!result) throw new Error("제목을 입력해 주세요.");
  return result;
};
// 이미지는 업로드한 Storage 주소나 사이트 안 경로만. (Supabase 없이 개발할 때는 data: 주소 허용)
const image = (value: unknown, allowDataUrls: boolean) => {
  const result = String(value ?? "");
  if (result === "" || result.startsWith("/") || result.startsWith("https://") || (allowDataUrls && result.startsWith("data:image/"))) return result;
  throw new Error("이미지는 업로드한 뒤 저장해 주세요.");
};

/** 관리자가 보낸 콘텐츠를 표에 맞게 정리·검증합니다. */
export function validateContent(value: unknown, allowDataUrls = !hasSupabase()): SiteContent {
  const data = value as Record<string, unknown> | null;
  if (!data || typeof data !== "object") throw new Error("콘텐츠 형식이 올바르지 않습니다.");
  return {
    news: list(data.news).map((item) => ({ id: id(item.id), title: title(item.title), body: text(item.body, 5000), pinned: item.pinned === true, enabled: item.enabled !== false, date: date(item.date) })),
    events: list(data.events).map((item) => ({ id: id(item.id), title: title(item.title), body: text(item.body, 5000), image: image(item.image, allowDataUrls), enabled: item.enabled !== false, start: date(item.start), end: date(item.end) })),
    popups: list(data.popups).map((item) => {
      const link = String(item.link ?? "");
      if (link && (!link.startsWith("/") || link.startsWith("//"))) throw new Error("팝업 연결 주소는 /reservation처럼 사이트 안 경로로 입력해 주세요.");
      return { id: id(item.id), title: title(item.title), body: text(item.body, 5000), image: image(item.image, allowDataUrls), link, enabled: item.enabled === true, start: date(item.start), end: date(item.end) };
    }),
  };
}
