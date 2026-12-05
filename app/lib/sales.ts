export type SaleAmounts = { card: number; cash: number; transfer: number; other: number; refund: number };
export type DailySale = SaleAmounts & { date: string; note: string; revision: number; updatedAt: string };
export type SalesGroup = "day" | "week" | "month" | "weekday" | "year";
export const saleFields = { card: "카드", cash: "현금", transfer: "계좌이체", other: "기타", refund: "환불" } as const;
export const emptyAmounts: SaleAmounts = { card: 0, cash: 0, transfer: 0, other: 0, refund: 0 };
export function koreaDate() { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); }
export function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function gross(sale: SaleAmounts) { return sale.card + sale.cash + sale.transfer + sale.other; }
export function net(sale: SaleAmounts) { return gross(sale) - sale.refund; }
export function weekStart(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}
export function addDays(value: string, days: number) {
  const date = new Date(`${value}T00:00:00Z`); date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
export function validateSale(input: unknown): { date: string; note: string; expectedRevision: number } & SaleAmounts {
  if (!input || typeof input !== "object") throw new Error("매출 입력값을 확인해 주세요.");
  const value = input as Record<string, unknown>;
  if (!validDate(value.date) || value.date < "2000-01-01" || value.date > koreaDate()) throw new Error("매출일은 2000년 이후부터 오늘까지 선택할 수 있습니다.");
  for (const field of Object.keys(saleFields)) if (typeof value[field] !== "number" || !Number.isSafeInteger(value[field]) || Number(value[field]) < 0 || Number(value[field]) > 1_000_000_000) throw new Error("금액은 0원 이상 10억 원 이하의 정수로 입력해 주세요.");
  if (typeof value.note !== "string" || value.note.length > 1000) throw new Error("메모는 1,000자 이내로 입력해 주세요.");
  if (!Number.isSafeInteger(value.expectedRevision) || Number(value.expectedRevision) < 0) throw new Error("매출 수정 버전이 올바르지 않습니다. 다시 불러와 주세요.");
  return { date: value.date, card: Number(value.card), cash: Number(value.cash), transfer: Number(value.transfer), other: Number(value.other), refund: Number(value.refund), note: value.note.trim(), expectedRevision: Number(value.expectedRevision) };
}
export type SalesSummary = { key: string; label: string; gross: number; refund: number; net: number; days: number; average: number };
export function summarizeSales(sales: DailySale[], group: SalesGroup, from: string, to: string): SalesSummary[] {
  const result = new Map<string, SalesSummary>();
  const weekdays = ["월요일", "화요일", "수요일", "목요일", "금요일", "토요일", "일요일"];
  const entry = (key: string, label: string) => {
    if (!result.has(key)) result.set(key, { key, label, gross: 0, refund: 0, net: 0, days: 0, average: 0 });
    return result.get(key)!;
  };
  if (group === "weekday") weekdays.forEach((label, index) => entry(String(index), label));
  for (const sale of sales) {
    if (sale.date < from || sale.date > to) continue;
    const weekday = (new Date(`${sale.date}T00:00:00Z`).getUTCDay() + 6) % 7;
    const key = group === "day" ? sale.date : group === "week" ? weekStart(sale.date) : group === "month" ? sale.date.slice(0, 7) : group === "year" ? sale.date.slice(0, 4) : String(weekday);
    const label = group === "week" ? `${key} ~ ${addDays(key, 6).slice(5)}` : group === "weekday" ? weekdays[weekday] : key;
    const current = entry(key, label);
    current.gross += gross(sale); current.refund += sale.refund; current.net += net(sale); current.days += 1;
  }
  return [...result.values()].sort((a, b) => a.key.localeCompare(b.key)).map((item) => ({ ...item, average: item.days ? Math.round(item.net / item.days) : 0 }));
}
