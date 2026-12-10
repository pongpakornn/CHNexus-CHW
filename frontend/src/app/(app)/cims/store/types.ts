// StockModel ของ API (ชื่อ property แบบ camelCase)
export type Stock = {
  stkId: number;
  /** name of the coil count (script 81): null = COIL · LOT · TAG */
  countUnit?: string | null;
  code: string;
  name: string;
  unit: string;
  isMain: boolean;
  isLiveView: boolean;
  useMaxMin: boolean;
  allowDecimal: boolean;
  countCoil: boolean;
  showCoilRowsSetting: boolean | null;
  showCoilRows: boolean;
  maxMinDecimalSetting: boolean | null;
  maxMinDecimal: boolean;
  notSetButton: boolean;
  thirdButtonText: string;
  cardStyleSetting: string | null;
  stockType: string | null;
  /** null = STORE (MAX-MIN) · "COATING" (SUBCONTRACT STORE) */
  stockGroup?: string | null;
  /** comma-separated stock codes whose parts this stock shares ("STORE-WIP,STORE-FG"); null = none */
  sharePartsFrom?: string | null;
  /** coating flow: next / previous stock code (COAT -> ZINC); null = not part of a flow */
  flowTo?: string | null;
  flowFrom?: string | null;
  /** one-stock flow (script 131, STORE-OUTS): FlowTo = own code · IN = waiting · OUT = sent · RETURN = ready */
  isSelfFlow?: boolean;
  /** MANAGE STOCK menus of this stock (script 131): null = default (coil stock: all · other: none) */
  manageMenus?: string | null;
  cardStyle: string;
  coilRowColumns: string | null;
  columnOrder: string | null;
  colNo: boolean;
  colImage: boolean;
  colCustomer: boolean;
  colCode: boolean;
  colPartA: boolean;
  colPartB: boolean;
  colPartNo: boolean;
  colModel: boolean;
  colName: boolean;
  colQty: boolean;
  colStockBox: boolean;
  colStockPcs: boolean;
  colRemark: boolean;
  groupBy: string;
  maxMinBasis: string;
  maxMinUnit: string;
  inPickList: boolean;
  inSupplier: boolean;
  inSysQr: boolean;
  inExcel: boolean;
  inSupplierImport: boolean;
  pentaPicking?: boolean;
  showManageStock?: boolean;
  outPickList: boolean;
  outSupplier: boolean;
  outSysQr: boolean;
  formatIds: number[];
  qtyHeader: string;
  maxHeader: string;
  minHeader: string;
  boxHeader: string;
  unitDisplay: string;
  displayName: string;
};

export type Product = {
  partId: number;
  partCode: string;
  partName: string;
  customer: string;
  partA: string;
  partB: string;
  partNo: string;
  model: string;
  category: string;
  supplier: string;
  bin: string;
  groupKey: string;
  packSize: string;
  max: string;
  min: string;
  qty: string;
  stockBox: string;
  stockPcs: string;
  remark: string;
  stockStatus: string;
  /** per-part unit (KG / TON / SHEET / PCS) - null when not set */
  unit?: string | null;
  /** ➕ ค่าช่องกรอกเพิ่มเองที่เปิดแสดง { CF12: "..." } */
  cf?: Record<string, string> | null;
  imageUrl: string | null;
  /** coating flow: 1 = at the first stock · 2 = sent to plating · 3 = back (done) */
  flowStage?: 1 | 2 | 3 | null;
  flowSent?: number | null;
  flowDone?: number | null;
};

// PD CODE on screen: STORE-WIP parts keep PartCode "-" / "-." -> show PART B instead (display only, edits still key on partCode)
// PART A / B column: both codes, blanks / "-" skipped
export const partAB = (p: Pick<Product, "partA" | "partB">) => [p.partA, p.partB].map((x) => (x ?? "").trim()).filter((x) => x && x !== "-").join(" / ") || "-";
export const codeOf = (p: Pick<Product, "partCode" | "partB">) => {
  const c = (p.partCode ?? "").trim();
  return !/[A-Za-z0-9]/.test(c) && p.partB ? p.partB : p.partCode; // "-", "-." ...
};

// PRINT PACKING card (POST /store/{stkId}/manage/packing) - qr = the part's SYSTEM QR text
export type PackCard = { partId: number; partA: string; partB: string; model: string; customer: string; partNo: string; name: string; packSize: string; qr: string };

export type Counts = { total: number; max: number; min: number; noOrder: number } | null;

// สีสถานะ (StatusToColorConverter): ยังไม่ตั้ง MAX-MIN = เทา · ต่ำกว่า MIN = แดง · หมด = แดงเข้ม · เกิน MAX = เขียวแก่ · ปกติ = เขียว
export const STATUS_COLOR = (s: string) =>
  ({ UNDER_MIN: "#dc143c", OUT_OF_STOCK: "#8b0000", OVER_MAX: "#2f8247", NORMAL_GOOD: "#4caf50", NORMAL: "#4caf50" })[s?.trim() ?? ""] ?? "#d3d3d3";

// สี / ป้ายของการ์ดสินค้าตามสถานะ (StoreMaxMinView.CardTone)
export function cardTone(s: string) {
  const red = s === "UNDER_MIN" || s === "OUT_OF_STOCK";
  const green = s === "NORMAL_GOOD" || s === "OVER_MAX" || s === "NORMAL";
  return {
    bg: red ? "#ffebee" : green ? "#e8f5e9" : "#faf9fc",
    line: red ? "#e53935" : s === "OVER_MAX" ? "#2e7d32" : green ? "#43a047" : "#c9c3d3",
    label: red ? "LOW STOCK" : s === "OVER_MAX" ? "OVER MAX" : green ? "NORMAL" : "NO MAX-MIN",
  };
}

// ชื่อคอลัมน์ตามรหัส (StockModel.ColumnOrder)
export const COLUMN_LABEL: Record<string, string> = {
  NO: "NO.",
  IMAGE: "IMAGE",
  CUSTOMER: "CUSTOMER",
  CODE: "PD CODE",
  PARTA: "PART A",
  PARTB: "PART B",
  PARTAB: "PART A / B",
  PARTNO: "PART NO",
  MODEL: "MODEL",
  NAME: "PRODUCT NAME",
  UNIT: "UNIT",
  MAXMIN: "MAX / MIN",
  QTY: "QTY",
  BOX: "STOCK (BOX)",
  COIL: "STOCK (COIL)",
  PCS: "STOCK (PCS)",
  REMARK: "REMARK",
  SUPPLIER: "SUPPLIER",
  CATEGORY: "CATEGORY",
  PACKSIZE: "PACKING",
  BIN: "BIN",
};
