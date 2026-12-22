// ไอคอน (ภาพขาว) + สีของแต่ละคลัง ดูจากท้ายรหัสคลัง - ใช้ร่วมกันทั้ง Dashboard และหน้า Store
//   MAT / PANTA / MSH = CoilMaterial · PC = products · WIP / COAT / ZINC / OUTS = wip · PIPE = pipe · CONS = Consumables · SP = Sparepart · CPN = component
//   คลังที่ไม่รู้จัก = products + สีตามลำดับ
const img = (n: string) => `/images/stocks/${n}.png`;

const STOCK_ICON: Record<string, [string, string]> = {
  MAT: [img("coil"), "#8b5cf6"],
  PANTA: [img("coil"), "#3b82f6"],
  PC: [img("products"), "#06b6d4"],
  SP: [img("sparepart"), "#f59e0b"],
  CPN: [img("component"), "#14b8a6"],
  WIP: [img("wip"), "#2563eb"],
  COAT: [img("wip"), "#7c3aed"],
  ZINC: [img("wip"), "#0d9488"],
  OUTS: [img("outs"), "#ea580c"], // outsource (subcontract) line art, นนท์ 2026-12-11
  PIPE: [img("pipe"), "#0284c7"],
  CONS: [img("consumables"), "#6366f1"],
  MSH: [img("coil"), "#2563eb"],
};
// WIP stocks (WIP / COAT / ZINC / OUTS) keep StockType PRODUCT in data but show the WIP icon
const WIP_CODES = new Set(["WIP", "COAT", "ZINC", "OUTS"]);
// line drawing shown on a SHOW card when the part has no photo
const LINE_ART: Record<string, string> = { WIP: img("wip-line"), PIPE: img("pipe-line") };
const FALLBACK = ["#8b5cf6", "#3b82f6", "#06b6d4", "#f59e0b", "#14b8a6", "#ec4899"];

// ประเภทคลัง (Nexus.Stocks.StockType) - เลือกตอนสร้าง / แก้คลัง = ไอคอนของคลัง
export const STOCK_TYPES = [
  { value: "MATERIAL", label: "Material", hint: "เหล็ก / Coil (แบบ STOCK-MAT)", icon: img("coil"), color: "#8b5cf6" },
  { value: "PRODUCT", label: "Product", hint: "สินค้า (แบบ STORE-PC)", icon: img("products"), color: "#06b6d4" },
  { value: "SPAREPART", label: "Spare part", hint: "อะไหล่ (แบบ STORE-SP)", icon: img("sparepart"), color: "#f59e0b" },
  { value: "COMPONENT", label: "Component", hint: "ชิ้นส่วน (แบบ STORE-CPN)", icon: img("component"), color: "#14b8a6" },
  { value: "CONSUMABLE", label: "Consumable", hint: "วัสดุสิ้นเปลือง (แบบ STOCK-CONS)", icon: img("consumables"), color: "#6366f1" },
  { value: "WIP", label: "WIP", hint: "งานระหว่างผลิต (แบบ STORE-WIP)", icon: img("wip"), color: "#2563eb" },
  { value: "PIPE", label: "Pipe", hint: "ท่อ / Pipe & Tube (แบบ STORE-PIPE)", icon: img("pipe"), color: "#0284c7" },
  { value: "OUTSOURCE", label: "Outsource", hint: "ส่งผู้รับจ้างภายนอก (แบบ STORE-OUTS)", icon: img("outs"), color: "#ea580c" },
] as const;

/** [ภาพไอคอน, สีประจำคลัง] - ไอคอนตามประเภทคลัง (ถ้ามี) · สีตามรหัสคลังเดิม ถ้าไม่รู้จักใช้สีของประเภท */
const suffix = (code: string) => (code ?? "").split("-").pop()!.toUpperCase();
export const stockIcon = (code: string, i: number, type?: string | null): [string, string] => {
  const sfx = suffix(code);
  const byCode = STOCK_ICON[sfx];
  if (byCode && WIP_CODES.has(sfx)) return byCode;
  const t = STOCK_TYPES.find((x) => x.value === type);
  if (t) return [t.icon, byCode?.[1] ?? t.color];
  return byCode ?? [img("products"), FALLBACK[i % FALLBACK.length]];
};

/** line drawing for a SHOW card without a photo (WIP / PIPE stocks) - null = use the stock icon */
export const stockLineArt = (code: string, type?: string | null): string | null =>
  LINE_ART[WIP_CODES.has(suffix(code)) ? "WIP" : suffix(code) === "PIPE" ? "PIPE" : (type ?? "")] ?? null;


export const COIL_ICON = img("coil");

/** พื้นไล่สีของกรอบไอคอน (สีอ่อน -> สีประจำคลัง) */
export const tileStyle = (col: string): React.CSSProperties => ({
  background: `linear-gradient(145deg, color-mix(in srgb, ${col} 62%, white), ${col})`,
  boxShadow: `0 6px 14px -7px ${col}, inset 0 1px 0 rgb(255 255 255 / .35)`,
});
