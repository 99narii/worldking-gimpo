import "server-only";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { type DailySale, validateSale } from "../sales";
import { getSupabase, hasSupabase } from "./supabase";

const path = join(process.cwd(), ".local-data", "daily-sales.json");
let queue: Promise<unknown> = Promise.resolve();
export class SalesConflict extends Error {}
function localOnly() { if (process.env.NODE_ENV === "production") throw new Error("운영 환경에서는 Supabase 연결이 필요합니다."); }
async function readLocal(): Promise<DailySale[]> {
  localOnly();
  try { return JSON.parse(await readFile(path, "utf8")); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return []; throw error; }
}
export async function getSales(): Promise<DailySale[]> {
  if (!hasSupabase()) { await queue; return readLocal(); }
  const client = getSupabase();
  const records: DailySale[] = [];
  let offset = 0;
  while (true) {
    const { data, error, count } = await client.from("daily_sales").select("sale_date,card,cash,transfer,other,refund,note,revision,updated_at", { count: "exact" }).order("sale_date", { ascending: false }).range(offset, offset + 499);
    if (error) throw new Error("매출을 불러오지 못했습니다. Supabase SQL 적용 여부를 확인해 주세요.");
    records.push(...data.map((item) => ({ date: item.sale_date, card: Number(item.card), cash: Number(item.cash), transfer: Number(item.transfer), other: Number(item.other), refund: Number(item.refund), note: item.note, revision: item.revision, updatedAt: item.updated_at })));
    offset += data.length;
    if (!data.length || offset >= (count ?? offset)) break;
  }
  return records;
}
export async function saveSale(input: ReturnType<typeof validateSale>, actorId: string): Promise<void> {
  if (hasSupabase()) {
    const { error } = await getSupabase().rpc("save_daily_sale", { p_date: input.date, p_card: input.card, p_cash: input.cash, p_transfer: input.transfer, p_other: input.other, p_refund: input.refund, p_note: input.note, p_expected_revision: input.expectedRevision, p_actor: actorId });
    if (error?.code === "40001") throw new SalesConflict("다른 창에서 매출이 변경되었습니다. 새로고침한 뒤 다시 확인해 주세요.");
    if (error) throw new Error("매출을 저장하지 못했습니다. 입력값과 Supabase 연결을 확인해 주세요.");
    return;
  }
  const operation = queue.then(async () => {
    const sales = await readLocal();
    const existing = sales.find((sale) => sale.date === input.date);
    if ((existing?.revision ?? 0) !== input.expectedRevision) throw new SalesConflict("다른 창에서 매출이 변경되었습니다. 새로고침한 뒤 다시 확인해 주세요.");
    const { expectedRevision, ...amounts } = input;
    const next: DailySale = { ...amounts, revision: expectedRevision + 1, updatedAt: new Date().toISOString() };
    const result = [...sales.filter((sale) => sale.date !== next.date), next].sort((a, b) => b.date.localeCompare(a.date));
    await mkdir(join(process.cwd(), ".local-data"), { recursive: true });
    const temporary = `${path}.${randomUUID()}.tmp`;
    await writeFile(temporary, JSON.stringify(result, null, 2), { mode: 0o600 });
    await rename(temporary, path);
  });
  queue = operation.catch(() => {});
  await operation;
}
