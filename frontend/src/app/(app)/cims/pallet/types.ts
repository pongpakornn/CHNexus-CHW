// PALLET CONTROL shared types + signal definitions (API: /pallets/summary, /pallets, /pallets/sync)
export type PStatus = "IN" | "OUT" | "REPAIR" | "OTHER";
export type PCustomer = { customer: string; name: string; total: number; inStock: number; out: number; repair: number; other: number; types: string[] };
export type PSummary = { customers: PCustomer[]; syncedAt: string | null; canSync: boolean };
export type PRow = { palletCode: string; palletType: string; status: PStatus; statusText: string; updatedAt: string | null };
export type PSync = { added: number; updated: number; unchanged: number; total: number; syncedAt: string | null };

// Signal = colour + glyph + label (never colour alone). Colours: success / info tokens, amber + gray already used in the house.
export const SIGNAL: Record<PStatus, { label: string; th: string; color: string; glyph: string }> = {
  IN: { label: "IN STOCK", th: "อยู่ในคลัง", color: "var(--success)", glyph: "✓" },
  OUT: { label: "OUT / AT CUSTOMER", th: "ส่งออกไปใช้งาน", color: "var(--info)", glyph: "↗" },
  REPAIR: { label: "REPAIR", th: "ส่งซ่อม", color: "#f59e0b", glyph: "⚒" },
  OTHER: { label: "UNKNOWN", th: "ไม่ทราบสถานะ", color: "#9ca3af", glyph: "?" },
};
export const sig = (s: string) => SIGNAL[s as PStatus] ?? SIGNAL.OTHER;
export const STATUS_ORDER: PStatus[] = ["IN", "OUT", "REPAIR", "OTHER"];
// flashKeys builds a CSS attribute selector: strip quotes / backslashes from keys (same helper for the data attribute and the keys)
export const fk = (s: string) => s.replace(/["\\]/g, "_");
