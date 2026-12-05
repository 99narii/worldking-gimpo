import "server-only";
import { createClient } from "@supabase/supabase-js";
import WebSocket from "ws";

type RealtimeTransport = NonNullable<NonNullable<Parameters<typeof createClient>[2]>["realtime"]>["transport"];

export function hasSupabase() { return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY); }
export function getSupabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase 환경변수가 설정되지 않았습니다.");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    // ws supports the WebSocket constructor at runtime; its overloaded Node types differ.
    realtime: { transport: WebSocket as unknown as RealtimeTransport },
  });
}
