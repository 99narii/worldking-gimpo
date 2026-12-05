import { randomUUID } from "node:crypto";
import { getAdminSession, noStore, sameOrigin } from "../../../lib/server/admin-auth";
import { getSupabase, hasSupabase } from "../../../lib/server/supabase";

const fail = (message: string, status: number) => Response.json({ error: message }, { status, headers: noStore });
const TYPES: Record<string, { ext: string; max: number }> = {
  "image/jpeg": { ext: "jpg", max: 5 },
  "image/png": { ext: "png", max: 5 },
  "image/webp": { ext: "webp", max: 5 },
  "image/gif": { ext: "gif", max: 5 },
};

/** 이벤트·팝업 이미지 업로드(form-data "file") → { url }. Supabase Storage 공개 버킷 site-media에 저장합니다. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return fail("허용되지 않은 요청입니다.", 403);
  if (!(await getAdminSession())) return fail("로그인이 필요합니다.", 401);
  if (Number(request.headers.get("content-length")) > 6 * 1024 * 1024) return fail("파일이 너무 큽니다.", 413);
  let file: File;
  try {
    const value = (await request.formData()).get("file");
    if (!(value instanceof File)) throw new Error();
    file = value;
  } catch {
    return fail("파일을 받지 못했습니다.", 400);
  }
  const type = TYPES[file.type];
  if (!type) return fail("JPG·PNG·WebP·GIF 이미지만 올릴 수 있어요.", 415);
  if (file.size > type.max * 1024 * 1024) return fail(`${type.max}MB 이하 파일만 올릴 수 있어요.`, 413);
  const bytes = Buffer.from(await file.arrayBuffer());
  // Supabase 없이 개발할 때는 저장소가 없으므로 data: 주소로 돌려줍니다.
  if (!hasSupabase()) return Response.json({ url: `data:${file.type};base64,${bytes.toString("base64")}` }, { headers: noStore });
  const now = new Date();
  const path = `uploads/${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}/${randomUUID()}.${type.ext}`;
  const storage = getSupabase().storage.from("site-media");
  const { error } = await storage.upload(path, bytes, { contentType: file.type, cacheControl: "31536000", upsert: false });
  if (error) return fail("파일을 올리지 못했습니다. 잠시 후 다시 시도해 주세요.", 503);
  return Response.json({ url: storage.getPublicUrl(path).data.publicUrl }, { headers: noStore });
}
