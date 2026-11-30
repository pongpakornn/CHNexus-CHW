"use client";
import { useId, type ReactNode } from "react";
import type { DataField, MifcNodeData, StrokeStyle } from "./types";

export type SymbolKind = "icon" | "process" | "process-line" | "area" | "text" | "data" | "shape";

export type ShapeKind =
  | "rect"
  | "round"
  | "circle"
  | "ellipse"
  | "diamond"
  | "triangle"
  | "hexagon"
  | "parallelogram"
  | "burst"
  | "bubble"
  | "document"
  | "cylinder"
  | "block-arrow"
  | "line"
  | "double-arrow"
  | "vline";

export interface SymbolCategory {
  key: string;
  name: string;
  nameTh: string;
}

export interface SymbolDef {
  key: string;
  name: string;
  nameTh: string;
  category: string;
  kind: SymbolKind;
  width: number;
  height: number;
  color: string;
  defaultLabel: string;
  defaultSubLabel?: string;
  defaultFields?: DataField[];
  /** default style values copied into node data on create */
  defaults?: Partial<MifcNodeData>;
  shape?: ShapeKind;
  /** draw the label on top of the icon instead of below */
  labelInside?: boolean;
  /** SVG content in a 100x100 viewBox. `c` accent color, `u` unique id prefix */
  draw?: (c: string, u: string) => ReactNode;
  keywords?: string;
  /** custom picture (uploaded in TOOLS); replaces `draw` */
  imageUrl?: string;
}

export const SYMBOL_CATEGORIES: SymbolCategory[] = [
  { key: "process", name: "Process & Area", nameTh: "กระบวนการ / พื้นที่" },
  { key: "inventory", name: "Stock & Store", nameTh: "สต็อก / คลัง" },
  { key: "kanban", name: "Kanban & PDS", nameTh: "คัมบัง / PDS" },
  { key: "info", name: "Information", nameTh: "ข้อมูล / สารสนเทศ" },
  { key: "post", name: "Post & Box", nameTh: "โพสต์ / กล่อง" },
  { key: "people", name: "People & Check", nameTh: "คน / ตรวจสอบ" },
  { key: "transport", name: "Transportation", nameTh: "การขนส่ง" },
  { key: "shape", name: "Shapes & Text", nameTh: "รูปทรง / ข้อความ" },
];

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

const INK = "#1f2937";
const tint = (c: string, alpha = "22") => (/^#[0-9a-f]{6}$/i.test(c) ? `${c}${alpha}` : c);

const T = (x: number, y: number, s: string, size = 16, fill = INK, weight = 700, family?: string) => (
  <text
    x={x}
    y={y}
    textAnchor="middle"
    dominantBaseline="central"
    fontSize={size}
    fontWeight={weight}
    fill={fill}
    fontFamily={family ?? "inherit"}
  >
    {s}
  </text>
);

const tab = (cx: number, cy: number, fill = "#fff") => (
  <circle cx={cx} cy={cy} r={9} fill={fill} stroke={INK} strokeWidth={3} />
);

function person(x: number, y: number, s: number, shirt: string, helmet = "#facc15") {
  // front-view worker, origin top-left, ~ 40 x 80 units * s
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x={8} y={74} width={10} height={18} rx={3} fill="#334155" />
      <rect x={22} y={74} width={10} height={18} rx={3} fill="#334155" />
      <rect x={6} y={89} width={13} height={5} rx={2.5} fill="#111827" />
      <rect x={21} y={89} width={13} height={5} rx={2.5} fill="#111827" />
      <path d="M2 50 C2 42 8 38 14 38 H26 C32 38 38 42 38 50 V76 H2 Z" fill={shirt} stroke="rgba(0,0,0,.25)" strokeWidth={1.5} />
      <rect x={2} y={56} width={36} height={4} fill="#fde047" />
      <rect x={2} y={64} width={36} height={4} fill="#fde047" />
      <circle cx={20} cy={26} r={11} fill="#fcd5b5" stroke="#c08457" strokeWidth={1.2} />
      <path d="M8 22 C8 8 32 8 32 22 Z" fill={helmet} stroke="rgba(0,0,0,.25)" strokeWidth={1.2} />
      <rect x={5} y={20} width={30} height={4} rx={2} fill={helmet} />
      <circle cx={16} cy={28} r={1.3} fill="#1f2937" />
      <circle cx={24} cy={28} r={1.3} fill="#1f2937" />
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* catalog                                                             */
/* ------------------------------------------------------------------ */

const SHAPE_DEFAULTS: Partial<MifcNodeData> = {
  fill: "#ffffff",
  stroke: "#1f2937",
  strokeWidth: 2,
  strokeStyle: "solid",
  textColor: "#111827",
  fontSize: 13,
  bold: true,
  align: "center",
};

const shape = (
  key: string,
  name: string,
  nameTh: string,
  s: ShapeKind,
  w: number,
  h: number,
  label = "",
  defaults: Partial<MifcNodeData> = {},
  category = "shape",
): SymbolDef => ({
  key,
  name,
  nameTh,
  category,
  kind: "shape",
  shape: s,
  width: w,
  height: h,
  color: (defaults.stroke as string) ?? "#1f2937",
  defaultLabel: label,
  defaults: { ...SHAPE_DEFAULTS, ...defaults },
});

export const SYMBOLS: SymbolDef[] = [
  /* ================= Process & Area ================= */
  {
    key: "process",
    name: "Process (Data)",
    nameTh: "กระบวนการ + ข้อมูล",
    category: "process",
    kind: "process",
    width: 190,
    height: 140,
    color: "#2563eb",
    defaultLabel: "Process",
    defaultSubLabel: "1 SHIFT",
    defaultFields: [
      { key: "C/T", value: "20 sec" },
      { key: "C/O", value: "10 min" },
      { key: "Man", value: "2" },
    ],
  },
  shape("process-box", "Process Box", "กล่องกระบวนการ", "rect", 130, 110, "PM-300-02", { fontSize: 14 }, "process"),
  {
    key: "process-line",
    name: "Process Line (Stations)",
    nameTh: "ไลน์ผลิตหลายสถานี",
    category: "process",
    kind: "process-line",
    width: 300,
    height: 120,
    color: "#1f2937",
    defaultLabel: "Zone J",
    defaults: { stations: ["PM-200-36", "PM-200-26", "PM-200-34", "PM-200-35", "PM-200-30"] },
  },
  {
    key: "customer",
    name: "Customer",
    nameTh: "ลูกค้า",
    category: "process",
    kind: "icon",
    width: 100,
    height: 100,
    color: "#dc2626",
    defaultLabel: "Customer",
    defaultSubLabel: "1:2:x",
    draw: (c) => (
      <>
        <path d="M8 90 V48 L30 32 V48 L52 32 V48 L72 32 V12 H88 V90 Z" fill={tint(c)} stroke={c} strokeWidth={4} strokeLinejoin="round" />
        <rect x={40} y={64} width={18} height={26} rx={2} fill="#fff" stroke={c} strokeWidth={3} />
      </>
    ),
  },
  {
    key: "supplier",
    name: "Supplier",
    nameTh: "ผู้ส่งมอบ / ซัพพลายเออร์",
    category: "process",
    kind: "icon",
    width: 100,
    height: 100,
    color: "#0f766e",
    defaultLabel: "Supplier",
    defaultSubLabel: "2:1:X",
    draw: (c) => (
      <>
        <path d="M8 90 V48 L30 32 V48 L52 32 V48 L72 32 V12 H88 V90 Z" fill={tint(c)} stroke={c} strokeWidth={4} strokeLinejoin="round" />
        <rect x={18} y={60} width={14} height={12} rx={1.5} fill="#fff" stroke={c} strokeWidth={3} />
        <rect x={62} y={60} width={14} height={12} rx={1.5} fill="#fff" stroke={c} strokeWidth={3} />
      </>
    ),
  },
  shape("production-control", "Production Control", "ฝ่ายวางแผน / ควบคุมการผลิต", "rect", 170, 54, "PRODUCTION CONTROL", { fill: "#fde68a", stroke: "#b45309", textColor: "#1e3a8a", fontSize: 12 }, "process"),
  {
    key: "final-check",
    name: "Final / Quality Check",
    nameTh: "ตรวจสอบคุณภาพ (Final)",
    category: "process",
    kind: "icon",
    width: 90,
    height: 90,
    color: "#ca8a04",
    defaultLabel: "Final",
    labelInside: true,
    draw: (c) => (
      <>
        <rect x={6} y={6} width={88} height={88} rx={6} fill="#fff" stroke={INK} strokeWidth={3} />
        <path d="M50 12 L88 50 L50 88 L12 50 Z" fill="#fde047" stroke={c} strokeWidth={3.5} strokeLinejoin="round" />
      </>
    ),
  },
  {
    key: "staging-area",
    name: "Staging Area",
    nameTh: "พื้นที่พักงาน (Staging)",
    category: "process",
    kind: "area",
    width: 130,
    height: 90,
    color: "#1f2937",
    defaultLabel: "Staging & Shipping Area",
  },
  {
    key: "zone",
    name: "Zone / Line Area",
    nameTh: "โซน / พื้นที่ไลน์",
    category: "process",
    kind: "area",
    width: 360,
    height: 220,
    color: "#2563eb",
    defaultLabel: "Line Press",
  },

  /* ================= Stock & Store ================= */
  {
    key: "stock-pile",
    name: "Stock (Inventory Pile)",
    nameTh: "กองสต็อก (Inventory)",
    category: "inventory",
    kind: "icon",
    width: 70,
    height: 80,
    color: "#1f2937",
    defaultLabel: "7800 Pcs",
    keywords: "inventory stock wip",
    draw: (c, u) => {
      const d = "M8 90 C14 40 30 10 50 10 C70 10 86 40 92 90 Z";
      return (
        <>
          <defs>
            <clipPath id={`${u}-m`}>
              <path d={d} />
            </clipPath>
          </defs>
          <path d={d} fill="#fff" />
          <g clipPath={`url(#${u}-m)`} stroke={c} strokeWidth={3}>
            {Array.from({ length: 16 }).map((_, i) => (
              <line key={i} x1={-20 + i * 9} y1={95} x2={20 + i * 9} y2={5} />
            ))}
          </g>
          <path d={d} fill="none" stroke={c} strokeWidth={4} strokeLinejoin="round" />
        </>
      );
    },
  },
  {
    key: "inventory",
    name: "Inventory (Triangle)",
    nameTh: "สต็อกงาน (สามเหลี่ยม I)",
    category: "inventory",
    kind: "icon",
    width: 80,
    height: 80,
    color: "#ca8a04",
    defaultLabel: "Stock",
    defaultSubLabel: "0 pcs",
    draw: (c) => (
      <>
        <path d="M50 8 L94 90 H6 Z" fill="#fef9c3" stroke={c} strokeWidth={4} strokeLinejoin="round" />
        {T(50, 64, "I", 32, INK, 800)}
      </>
    ),
  },
  {
    key: "supermarket",
    name: "Supermarket / Rack",
    nameTh: "ซุปเปอร์มาร์เก็ต / ชั้นวาง",
    category: "inventory",
    kind: "icon",
    width: 70,
    height: 80,
    color: "#1f2937",
    defaultLabel: "Supermarket",
    draw: (c) => (
      <path d="M18 12 H78 V88 H18 M30 50 H78" fill="none" stroke={c} strokeWidth={7} strokeLinecap="square" strokeLinejoin="miter" />
    ),
  },
  {
    key: "store-in",
    name: "Store",
    nameTh: "สโตร์ (เข้าคลัง)",
    category: "inventory",
    kind: "icon",
    width: 70,
    height: 80,
    color: "#1f2937",
    defaultLabel: "Store",
    draw: (c) => (
      <>
        <path d="M30 12 H82 V88 H30" fill="none" stroke={c} strokeWidth={7} strokeLinejoin="miter" />
        <path d="M6 50 H62 M50 38 L64 50 L50 62" fill="none" stroke={c} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
      </>
    ),
  },
  {
    key: "fifo",
    name: "FIFO Lane",
    nameTh: "ช่องทาง FIFO",
    category: "inventory",
    kind: "icon",
    width: 130,
    height: 60,
    color: "#0891b2",
    defaultLabel: "FIFO",
    defaultSubLabel: "max 20",
    draw: (c) => (
      <>
        <path d="M4 26 H96 M4 74 H96" stroke={c} strokeWidth={5} strokeLinecap="round" />
        {T(44, 51, "FIFO", 20, c, 800)}
        <path d="M72 50 H90 M82 42 L90 50 L82 58" fill="none" stroke={c} strokeWidth={4} strokeLinecap="round" />
      </>
    ),
  },
  {
    key: "box-stack",
    name: "Parts Box Stack",
    nameTh: "กล่องชิ้นงาน / พาเลท",
    category: "inventory",
    kind: "icon",
    width: 80,
    height: 80,
    color: "#ef4444",
    defaultLabel: "Box",
    draw: (c) => (
      <>
        <path d="M12 38 L30 22 H88 L70 38 Z" fill={tint(c, "aa")} stroke="#fff" strokeWidth={1.5} />
        <path d="M70 38 L88 22 V74 L70 90 Z" fill="#b91c1c" stroke="#fff" strokeWidth={1.5} />
        <rect x={12} y={38} width={58} height={52} fill={c} stroke="#fff" strokeWidth={1.5} />
        <path d="M31 38 V90 M50 38 V90 M12 55 H70 M12 72 H70 M18 33 H76 M24 27 H82 M49 22 L31 38 M69 22 L51 38 M70 55 L88 39 M70 72 L88 56" stroke="#fff" strokeWidth={1.5} />
      </>
    ),
  },
  {
    key: "pds-skid",
    name: "PDS + Skid",
    nameTh: "PDS + สกิด",
    category: "inventory",
    kind: "icon",
    width: 80,
    height: 70,
    color: "#1f2937",
    defaultLabel: "PDS + Skid",
    draw: (c) => (
      <>
        <rect x={26} y={14} width={64} height={44} rx={2} fill="#fff" stroke={c} strokeWidth={3} />
        <rect x={18} y={22} width={64} height={44} rx={2} fill="#fff" stroke={c} strokeWidth={3} />
        <rect x={10} y={30} width={64} height={44} rx={2} fill="#fff" stroke={c} strokeWidth={3} />
        <path d="M10 74 V86 H74 V74" fill="none" stroke={c} strokeWidth={3} />
      </>
    ),
  },
  {
    key: "kanban-box",
    name: "Kanban Box",
    nameTh: "กล่องคัมบัง",
    category: "inventory",
    kind: "icon",
    width: 70,
    height: 80,
    color: "#1f2937",
    defaultLabel: "Kanban Box",
    draw: (c) => (
      <>
        <path d="M16 12 V88 H84 V40" fill="none" stroke={c} strokeWidth={6} strokeLinejoin="round" strokeLinecap="round" />
        <path d="M30 84 L40 20 M46 84 L56 20 M62 84 L72 20" stroke={c} strokeWidth={5} strokeLinecap="round" />
      </>
    ),
  },
  {
    key: "kb-chute",
    name: "K/B Chute",
    nameTh: "รางคัมบัง",
    category: "inventory",
    kind: "icon",
    width: 90,
    height: 70,
    color: "#1e40af",
    defaultLabel: "K/B Chute",
    draw: (c) => (
      <>
        <path d="M6 88 L94 52" stroke={INK} strokeWidth={6} strokeLinecap="round" />
        <path d="M6 88 V70" stroke={INK} strokeWidth={6} strokeLinecap="round" />
        <g transform="rotate(-22 50 60)">
          <rect x={22} y={52} width={24} height={20} rx={2} fill={c} stroke={INK} strokeWidth={2} />
          <rect x={26} y={44} width={16} height={8} fill="#bfdbfe" stroke={INK} strokeWidth={2} />
          <rect x={54} y={52} width={24} height={20} rx={2} fill={c} stroke={INK} strokeWidth={2} />
          <rect x={58} y={44} width={16} height={8} fill="#bfdbfe" stroke={INK} strokeWidth={2} />
        </g>
      </>
    ),
  },

  /* ================= Kanban & PDS ================= */
  {
    key: "pds",
    name: "PDS",
    nameTh: "PDS (Production Delivery Sheet)",
    category: "kanban",
    kind: "icon",
    width: 80,
    height: 60,
    color: "#1f2937",
    defaultLabel: "PDS",
    labelInside: true,
    draw: (c) => (
      <path d="M8 20 H92 V74 C76 64 62 90 46 80 C32 72 22 82 8 84 Z" fill="#fff" stroke={c} strokeWidth={3.5} strokeLinejoin="round" />
    ),
  },
  {
    key: "pw-kb",
    name: "PW. K/B",
    nameTh: "คัมบังเบิกงาน (PW)",
    category: "kanban",
    kind: "icon",
    width: 80,
    height: 56,
    color: "#ff4fd8",
    defaultLabel: "PW",
    labelInside: true,
    draw: (c) => (
      <>
        <rect x={6} y={26} width={80} height={56} rx={3} fill={c} stroke={INK} strokeWidth={3} />
        {tab(86, 26, "#f0abfc")}
      </>
    ),
  },
  {
    key: "pi-kb",
    name: "PI. K/B",
    nameTh: "คัมบังสั่งผลิต (PI)",
    category: "kanban",
    kind: "icon",
    width: 80,
    height: 56,
    color: "#0ea5e9",
    defaultLabel: "PI",
    labelInside: true,
    draw: (c) => (
      <>
        <path d="M20 26 H86 V82 H6 V40 Z" fill={c} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
        {tab(86, 26)}
      </>
    ),
  },
  {
    key: "e-kb",
    name: "e-K/B",
    nameTh: "คัมบังอิเล็กทรอนิกส์",
    category: "kanban",
    kind: "icon",
    width: 80,
    height: 56,
    color: "#1f2937",
    defaultLabel: "e-K/B",
    draw: (c) => (
      <>
        <rect x={6} y={26} width={80} height={56} rx={3} fill="#fff" stroke={c} strokeWidth={3} />
        {T(46, 55, "e-K/B", 18, INK, 800, "Georgia, 'Times New Roman', serif")}
        {tab(86, 26)}
      </>
    ),
  },
  {
    key: "temp-kb",
    name: "Temp. K/B",
    nameTh: "คัมบังชั่วคราว",
    category: "kanban",
    kind: "icon",
    width: 80,
    height: 56,
    color: "#b91c1c",
    defaultLabel: "Temp. K/B",
    draw: (c) => (
      <>
        <rect x={6} y={26} width={80} height={56} rx={3} fill={c} stroke={INK} strokeWidth={3} />
        <path d="M6 82 L86 26" stroke={INK} strokeWidth={3} />
        {tab(86, 26)}
      </>
    ),
  },
  {
    key: "signal-kb",
    name: "Signal K/B",
    nameTh: "คัมบังสัญญาณ",
    category: "kanban",
    kind: "icon",
    width: 64,
    height: 60,
    color: "#1f2937",
    defaultLabel: "Signal K/B",
    draw: (c) => (
      <>
        <path d="M8 14 H92 L50 90 Z" fill="#fff" stroke={c} strokeWidth={4} strokeLinejoin="round" />
        <rect x={36} y={22} width={28} height={28} fill="#fff" stroke={c} strokeWidth={3} />
        {T(50, 37, "S", 22, INK, 800, "Georgia, serif")}
      </>
    ),
  },

  /* ================= Information ================= */
  {
    key: "tablet",
    name: "Tablet",
    nameTh: "แท็บเล็ต",
    category: "info",
    kind: "icon",
    width: 60,
    height: 70,
    color: "#1f2937",
    defaultLabel: "Tablet",
    draw: (c) => <circle cx={50} cy={50} r={36} fill="#fff" stroke={c} strokeWidth={5} />,
  },
  {
    key: "instruction",
    name: "Instruction",
    nameTh: "คำสั่งงาน",
    category: "info",
    kind: "icon",
    width: 60,
    height: 70,
    color: "#1f2937",
    defaultLabel: "Instruction",
    draw: (c) => (
      <>
        <circle cx={50} cy={50} r={38} fill="#fff" stroke={c} strokeWidth={5} />
        <circle cx={50} cy={50} r={20} fill="#fff" stroke={c} strokeWidth={5} />
      </>
    ),
  },
  {
    key: "document",
    name: "Document (W/O, P/O)",
    nameTh: "เอกสาร (W/O, P/O, Picklist)",
    category: "info",
    kind: "icon",
    width: 64,
    height: 50,
    color: "#1f2937",
    defaultLabel: "W/O",
    labelInside: true,
    draw: (c) => (
      <path d="M8 14 H92 V86 H34 C18 86 8 78 8 66 Z" fill="#fff" stroke={c} strokeWidth={4} strokeLinejoin="round" />
    ),
  },
  {
    key: "forecast",
    name: "Forecast / Order",
    nameTh: "Forecast / Order",
    category: "info",
    kind: "icon",
    width: 90,
    height: 56,
    color: "#1f2937",
    defaultLabel: "Forcast",
    labelInside: true,
    draw: (c) => (
      <path d="M6 16 H94 V72 C78 62 64 92 48 80 C32 70 20 84 6 82 Z" fill="#fff" stroke={c} strokeWidth={3.5} strokeLinejoin="round" />
    ),
  },
  {
    key: "transmission",
    name: "Transmission",
    nameTh: "การส่งสัญญาณ / ข้อมูล",
    category: "info",
    kind: "icon",
    width: 50,
    height: 80,
    color: "#1f2937",
    defaultLabel: "Transmission",
    draw: (c) => (
      <>
        <rect x={24} y={6} width={52} height={88} rx={2} fill="#fff" stroke={c} strokeWidth={4} />
        <path d="M56 16 L38 52 H52 L42 84" fill="none" stroke={c} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" />
        <path d="M36 74 L42 86 L50 76" fill="none" stroke={c} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" />
      </>
    ),
  },
  {
    key: "computer",
    name: "Computer",
    nameTh: "คอมพิวเตอร์ / ระบบ",
    category: "info",
    kind: "icon",
    width: 90,
    height: 80,
    color: "#2563eb",
    defaultLabel: "Computer",
    draw: (c) => (
      <>
        <rect x={6} y={12} width={58} height={42} rx={4} fill="#e2e8f0" stroke="#475569" strokeWidth={2.5} />
        <rect x={11} y={17} width={48} height={32} rx={1.5} fill={c} />
        <path d="M11 17 H40 L22 49 H11 Z" fill="#fff" opacity={0.18} />
        <path d="M30 54 L27 64 H43 L40 54" fill="#94a3b8" stroke="#475569" strokeWidth={2} />
        <path d="M8 70 H60 L66 82 H2 Z" fill="#cbd5e1" stroke="#64748b" strokeWidth={2} strokeLinejoin="round" />
        <rect x={70} y={14} width={24} height={68} rx={3} fill="#cbd5e1" stroke="#475569" strokeWidth={2.5} />
        <path d="M75 24 H89 M75 30 H89" stroke="#64748b" strokeWidth={2} />
        <circle cx={82} cy={70} r={3} fill="#22c55e" />
      </>
    ),
  },
  {
    key: "printer",
    name: "Printer",
    nameTh: "เครื่องพิมพ์",
    category: "info",
    kind: "icon",
    width: 80,
    height: 80,
    color: "#475569",
    defaultLabel: "Printer",
    draw: (c) => (
      <>
        <rect x={26} y={12} width={48} height={30} rx={2} fill="#fff" stroke="#94a3b8" strokeWidth={2} />
        <rect x={10} y={36} width={80} height={36} rx={7} fill="#e2e8f0" stroke={c} strokeWidth={2.5} />
        <rect x={10} y={36} width={80} height={10} rx={5} fill="#cbd5e1" />
        <rect x={26} y={62} width={48} height={26} rx={2} fill="#fff" stroke="#94a3b8" strokeWidth={2} />
        <path d="M32 70 H68 M32 77 H60" stroke="#cbd5e1" strokeWidth={2} />
        <circle cx={78} cy={54} r={3.5} fill="#22c55e" />
      </>
    ),
  },
  {
    key: "data-box",
    name: "Production Data Box",
    nameTh: "ตารางข้อมูลการผลิต",
    category: "info",
    kind: "data",
    width: 230,
    height: 190,
    color: "#1e3a8a",
    defaultLabel: "Production Data",
    defaultFields: [
      { key: "Require Q'TY per day", value: "2,628 Pcs" },
      { key: "Working time/shift", value: "450 Min" },
      { key: "Over time", value: "180 Min" },
      { key: "Takt time", value: "20.54 Sec" },
      { key: "Actual Takt time", value: "28.76 Sec" },
      { key: "Cycle time", value: "27 Sec" },
      { key: "Direct worker", value: "7 Person" },
      { key: "Working day/month", value: "21 Day" },
    ],
  },
  {
    key: "data-note",
    name: "Line Data Note",
    nameTh: "กล่องข้อมูลไลน์ (CT/TT/OP)",
    category: "info",
    kind: "text",
    width: 200,
    height: 120,
    color: "#1d4ed8",
    defaultLabel: "Line Press 1 PM-300-02\nCT.= 3 Sec\nTT.= 10.27 Sec\nATT.= 14.38 Sec\nOP.= 1 Person\nOA.= %\nProductivity = Pcs/Hr",
    defaults: {
      fill: "#ffffff",
      stroke: "#1d4ed8",
      strokeStyle: "dotted",
      strokeWidth: 2,
      textColor: "#1d4ed8",
      fontSize: 11.5,
      bold: true,
      align: "left",
    },
  },

  /* ================= Post & Box ================= */
  {
    key: "waiting-post",
    name: "Waiting Post",
    nameTh: "โพสต์รอ (Waiting)",
    category: "post",
    kind: "icon",
    width: 70,
    height: 60,
    color: "#1f2937",
    defaultLabel: "Waiting Post",
    draw: (c) => (
      <>
        <rect x={8} y={22} width={84} height={58} fill="#fff" stroke={c} strokeWidth={3.5} />
        <path d="M50 22 V80 M8 46 H92" stroke={c} strokeWidth={3} />
      </>
    ),
  },
  {
    key: "heijunka-post",
    name: "Heijunka Post",
    nameTh: "โพสต์ปรับเรียบ (Heijunka)",
    category: "post",
    kind: "icon",
    width: 80,
    height: 70,
    color: "#1f2937",
    defaultLabel: "Heijunka Post",
    draw: (c) => (
      <>
        <rect x={6} y={12} width={88} height={76} fill="#fff" stroke={c} strokeWidth={3.5} />
        <path d="M6 30 H94 M6 48 H94 M28 12 V88 M50 12 V88 M72 12 V88" stroke={c} strokeWidth={2.5} />
        <path d="M17 48 V88 M39 48 V88 M61 48 V88 M83 48 V88 M6 60 H94 M6 74 H94" stroke={c} strokeWidth={1.5} />
      </>
    ),
  },
  {
    key: "lot-making-post",
    name: "Lot Making Post",
    nameTh: "โพสต์รวมล็อต",
    category: "post",
    kind: "icon",
    width: 80,
    height: 70,
    color: "#1f2937",
    defaultLabel: "Lot Making Post",
    draw: (c) => (
      <>
        <rect x={6} y={12} width={88} height={76} fill="#fff" stroke={c} strokeWidth={3.5} />
        <path d="M50 12 V88 M72 12 V88 M6 40 H50" stroke={c} strokeWidth={2.5} />
        <path d="M6 48 H50 M6 56 H50 M6 64 H50 M6 72 H50 M6 80 H50 M50 50 H94" stroke={c} strokeWidth={1.6} />
      </>
    ),
  },
  {
    key: "pattern-post",
    name: "Pattern Post",
    nameTh: "โพสต์แพทเทิร์น",
    category: "post",
    kind: "icon",
    width: 80,
    height: 70,
    color: "#1f2937",
    defaultLabel: "Pattern Post",
    draw: (c) => (
      <>
        <rect x={6} y={12} width={88} height={76} fill="#fff" stroke={c} strokeWidth={3.5} />
        <path d="M30 12 V88 M62 12 V88" stroke={c} strokeWidth={2.5} />
        {[
          [8, 28, 28],
          [32, 60, 52],
          [64, 92, 74],
        ].map(([x1, x2, y]) => (
          <path
            key={y}
            d={`M${x1 + 3} ${y} H${x2 - 3} M${x1 + 8} ${y - 5} L${x1 + 3} ${y} L${x1 + 8} ${y + 5} M${x2 - 8} ${y - 5} L${x2 - 3} ${y} L${x2 - 8} ${y + 5}`}
            fill="none"
            stroke={c}
            strokeWidth={2}
            strokeLinecap="round"
          />
        ))}
      </>
    ),
  },
  {
    key: "preparation-box",
    name: "Preparation Box",
    nameTh: "กล่องเตรียมงาน",
    category: "post",
    kind: "icon",
    width: 80,
    height: 64,
    color: "#1f2937",
    defaultLabel: "Preparation Box",
    draw: (c) => (
      <>
        <rect x={6} y={14} width={88} height={72} fill="#fff" stroke={c} strokeWidth={3.5} />
        <path d="M28 14 V86 M50 14 V86 M72 14 V86 M6 38 H94 M6 62 H94" stroke={c} strokeWidth={2.5} />
      </>
    ),
  },

  /* ================= People & Check ================= */
  {
    key: "operator",
    name: "Operator",
    nameTh: "พนักงาน (สัญลักษณ์)",
    category: "people",
    kind: "icon",
    width: 60,
    height: 60,
    color: "#2563eb",
    defaultLabel: "",
    draw: (c) => (
      <>
        <path
          d="M10 34 C10 88 90 88 90 34 C90 24 76 24 76 34 C76 70 24 70 24 34 C24 24 10 24 10 34 Z"
          fill="#fff"
          stroke={INK}
          strokeWidth={3.5}
          strokeLinejoin="round"
        />
        <circle cx={50} cy={48} r={17} fill={c} stroke="#1e3a8a" strokeWidth={3} />
        <circle cx={44} cy={42} r={5} fill="#fff" opacity={0.35} />
      </>
    ),
  },
  {
    key: "worker",
    name: "Worker",
    nameTh: "พนักงานหน้างาน",
    category: "people",
    kind: "icon",
    width: 60,
    height: 90,
    color: "#2563eb",
    defaultLabel: "Worker",
    draw: (c) => (
      <>
        {person(30, 4, 1, c)}
        <rect x={58} y={48} width={14} height={18} rx={1.5} fill="#fff" stroke="#64748b" strokeWidth={2} transform="rotate(8 65 57)" />
        <path d="M61 54 H69 M61 59 H69" stroke="#94a3b8" strokeWidth={1.5} transform="rotate(8 65 57)" />
      </>
    ),
  },
  {
    key: "inspector",
    name: "Supervisor / Inspector",
    nameTh: "หัวหน้างาน / ผู้ตรวจ",
    category: "people",
    kind: "icon",
    width: 60,
    height: 90,
    color: "#e2e8f0",
    defaultLabel: "Supervisor",
    imageUrl: "/images/mifc/inspector.webp", // นนท์ picture (2026-12-01) · drawing below kept for when the image is removed
    draw: (c) => (
      <>
        {person(30, 4, 1, c, "#2563eb")}
        <rect x={40} y={46} width={20} height={14} rx={1.5} fill="#fff" stroke="#64748b" strokeWidth={2} />
        <path d="M43 51 H57 M43 55 H53" stroke="#94a3b8" strokeWidth={1.5} />
      </>
    ),
  },
  {
    key: "eye-check",
    name: "Visual Check (Go See)",
    nameTh: "ตรวจด้วยสายตา",
    category: "people",
    kind: "icon",
    width: 70,
    height: 60,
    color: "#dc2626",
    defaultLabel: "Check",
    draw: (c) => (
      <>
        <path d="M6 50 C24 20 76 20 94 50 C76 80 24 80 6 50 Z" fill="#fff" stroke={c} strokeWidth={4} />
        <circle cx={50} cy={50} r={17} fill={c} />
        <circle cx={50} cy={50} r={7} fill="#111827" />
        <circle cx={44} cy={44} r={4} fill="#fff" />
      </>
    ),
  },
  {
    key: "andon",
    name: "Andon / Stop",
    nameTh: "แอนดอน / จุดหยุด",
    category: "people",
    kind: "icon",
    width: 60,
    height: 70,
    color: "#ef4444",
    defaultLabel: "Andon",
    draw: (c) => (
      <>
        <circle cx={50} cy={50} r={40} fill="#111827" />
        <circle cx={50} cy={50} r={32} fill={c} />
        <ellipse cx={40} cy={38} rx={12} ry={8} fill="#fff" opacity={0.35} />
      </>
    ),
  },
  {
    key: "problem",
    name: "Problem",
    nameTh: "ปัญหา (กล่องคำพูด)",
    category: "people",
    kind: "icon",
    width: 110,
    height: 70,
    color: "#1f2937",
    defaultLabel: "Problem",
    labelInside: true,
    draw: (c) => (
      <path
        d="M14 10 H86 C92 10 96 14 96 20 V58 C96 64 92 68 86 68 H40 L24 90 L28 68 H14 C8 68 4 64 4 58 V20 C4 14 8 10 14 10 Z"
        fill="#fff"
        stroke={c}
        strokeWidth={3.5}
        strokeLinejoin="round"
      />
    ),
  },

  /* ================= Transportation ================= */
  {
    key: "worker-cart",
    name: "Worker + Cart",
    nameTh: "คนเข็นรถเข็น",
    category: "transport",
    kind: "icon",
    width: 90,
    height: 80,
    color: "#2563eb",
    defaultLabel: "Hand Cart",
    draw: (c) => (
      <>
        <path d="M44 66 H92" stroke="#475569" strokeWidth={5} strokeLinecap="round" />
        <path d="M44 66 L36 34" stroke="#334155" strokeWidth={4} strokeLinecap="round" />
        <rect x={50} y={44} width={18} height={20} rx={2} fill="#1f2937" />
        <rect x={70} y={48} width={18} height={16} rx={2} fill="#22c55e" />
        <path d="M52 50 H66 M72 54 H86" stroke="#fff" strokeWidth={1.5} opacity={0.5} />
        <circle cx={54} cy={78} r={6} fill="#111827" />
        <circle cx={84} cy={78} r={6} fill="#111827" />
        {person(2, 8, 0.82, c)}
      </>
    ),
  },
  {
    key: "worker-carry",
    name: "Worker Carrying Box",
    nameTh: "คนยกกล่อง",
    category: "transport",
    kind: "icon",
    width: 60,
    height: 90,
    color: "#2563eb",
    defaultLabel: "Carry",
    draw: (c) => (
      <>
        {person(30, 4, 1, c)}
        <rect x={32} y={42} width={36} height={26} rx={2} fill="#d6a36b" stroke="#92400e" strokeWidth={2} />
        <path d="M32 52 H68" stroke="#92400e" strokeWidth={1.5} />
      </>
    ),
  },
  {
    key: "tugger",
    name: "Hand Pallet / Tugger",
    nameTh: "รถลากพาเลท / ขบวนรถ",
    category: "transport",
    kind: "icon",
    width: 110,
    height: 70,
    color: "#111827",
    defaultLabel: "Hand Pallet",
    draw: (c) => (
      <>
        <rect x={6} y={30} width={22} height={18} rx={2} fill="#fbcfe8" stroke="#64748b" strokeWidth={1.5} />
        <rect x={30} y={30} width={22} height={18} rx={2} fill="#bfdbfe" stroke="#64748b" strokeWidth={1.5} />
        <rect x={54} y={30} width={22} height={18} rx={2} fill="#fef3c7" stroke="#64748b" strokeWidth={1.5} />
        <rect x={6} y={50} width={22} height={14} rx={2} fill="#e9d5ff" stroke="#64748b" strokeWidth={1.5} />
        <rect x={30} y={50} width={22} height={14} rx={2} fill="#fff" stroke="#64748b" strokeWidth={1.5} />
        <rect x={54} y={50} width={22} height={14} rx={2} fill="#fbcfe8" stroke="#64748b" strokeWidth={1.5} />
        <rect x={4} y={64} width={76} height={5} rx={2} fill={c} />
        <path d="M84 68 V22 L92 16" fill="none" stroke={c} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
        <path d="M80 66 H90" stroke={c} strokeWidth={5} strokeLinecap="round" />
        <circle cx={14} cy={76} r={5} fill={c} />
        <circle cx={70} cy={76} r={5} fill={c} />
        <circle cx={88} cy={76} r={5} fill={c} />
      </>
    ),
  },
  {
    key: "forklift",
    name: "Forklift",
    nameTh: "รถโฟล์คลิฟท์",
    category: "transport",
    kind: "icon",
    width: 100,
    height: 80,
    color: "#facc15",
    defaultLabel: "Forklift",
    draw: (c) => (
      <>
        <path d="M60 10 V80" stroke="#374151" strokeWidth={5} strokeLinecap="round" />
        <path d="M60 76 H96" stroke="#374151" strokeWidth={4} strokeLinecap="round" />
        <rect x={64} y={44} width={30} height={30} rx={2} fill="#f1f5f9" stroke="#64748b" strokeWidth={2} />
        <path d="M64 59 H94 M79 44 V74" stroke="#94a3b8" strokeWidth={1.5} />
        <path d="M24 46 V22 H46 L54 46" fill="none" stroke="#111827" strokeWidth={4} strokeLinejoin="round" />
        <path d="M8 46 H56 V70 H8 Z" fill={c} stroke="#a16207" strokeWidth={2.5} strokeLinejoin="round" />
        <path d="M8 54 H22" stroke="#a16207" strokeWidth={2} />
        <rect x={30} y={36} width={10} height={10} rx={2} fill="#111827" />
        <circle cx={20} cy={76} r={9} fill="#111827" stroke="#6b7280" strokeWidth={3} />
        <circle cx={46} cy={76} r={9} fill="#111827" stroke="#6b7280" strokeWidth={3} />
      </>
    ),
  },
  {
    key: "truck",
    name: "Truck (CH)",
    nameTh: "รถบรรทุก CH",
    category: "transport",
    kind: "icon",
    width: 120,
    height: 80,
    color: "#e53935",
    defaultLabel: "Truck",
    defaultSubLabel: "2 times / day",
    draw: (c) => (
      <>
        <rect x={3} y={18} width={64} height={50} rx={3} fill="#f8fafc" stroke="#475569" strokeWidth={2.5} />
        <g transform="translate(19 26) scale(0.82)">
          <rect width={40} height={40} rx={7} fill={c} />
          <path d="M22 11h-6a9 9 0 0 0 0 18h6v-5h-6a4 4 0 0 1 0-8h6z" fill="#fff" />
          <path d="M24 11h4v7h4v-7h4v18h-4v-6h-4v6h-4z" fill="#fff" />
        </g>
        <path d="M68 32 H84 C88 32 90 34 92 38 L97 50 V68 H68 Z" fill="#64748b" stroke="#334155" strokeWidth={2.5} strokeLinejoin="round" />
        <path d="M72 36 H84 L90 49 H72 Z" fill="#bae6fd" />
        <rect x={2} y={66} width={96} height={5} rx={2} fill="#1f2937" />
        {[18, 40, 82].map((x) => (
          <g key={x}>
            <circle cx={x} cy={76} r={8.5} fill="#111827" />
            <circle cx={x} cy={76} r={3.5} fill="#9ca3af" />
          </g>
        ))}
      </>
    ),
  },

  /* ================= Shapes & Text ================= */
  {
    key: "text",
    name: "Text",
    nameTh: "ข้อความ",
    category: "shape",
    kind: "text",
    width: 160,
    height: 40,
    color: "#111827",
    defaultLabel: "ข้อความ / Text",
    defaults: { textColor: "#111827", fontSize: 16, bold: true, align: "center" },
  },
  shape("rect", "Rectangle", "สี่เหลี่ยม", "rect", 140, 70, "Text"),
  shape("round", "Rounded Rectangle", "สี่เหลี่ยมมุมมน", "round", 140, 70, "Text"),
  shape("circle", "Circle", "วงกลม", "circle", 90, 90, ""),
  shape("ellipse", "Ellipse", "วงรี", "ellipse", 140, 80, "Text"),
  shape("diamond", "Diamond", "ข้าวหลามตัด", "diamond", 100, 90, "Final", { fill: "#fde047" }),
  shape("triangle", "Triangle", "สามเหลี่ยม", "triangle", 90, 80, ""),
  shape("hexagon", "Hexagon", "หกเหลี่ยม", "hexagon", 120, 80, "Text"),
  shape("parallelogram", "Parallelogram", "สี่เหลี่ยมด้านขนาน", "parallelogram", 140, 70, "Input"),
  shape("burst", "Burst (Kaizen / Lead time)", "ดาว / Kaizen / Lead time", "burst", 170, 90, "23.40 Day", {
    fill: "#c7d2fe",
    stroke: "#6366f1",
    textColor: "#dc2626",
    fontSize: 18,
  }),
  shape("bubble", "Speech Bubble", "กล่องคำพูด", "bubble", 140, 80, "Problem"),
  shape("doc-shape", "Document", "เอกสาร", "document", 120, 70, "Forcast"),
  shape("cylinder", "Database", "ฐานข้อมูล", "cylinder", 90, 90, "DB", { fill: "#e0f2fe", stroke: "#0369a1" }),
  shape("block-arrow", "Block Arrow", "ลูกศรบล็อก", "block-arrow", 130, 60, "", { fill: "#1f2937" }),
  shape("line", "Line", "เส้นตรง", "line", 160, 24, "", { strokeWidth: 3 }),
  shape("double-arrow", "Lead Time Arrow ↔", "ลูกศรสองทาง (ช่วงเวลา)", "double-arrow", 240, 30, "", {
    stroke: "#dc2626",
    strokeWidth: 2,
    textColor: "#dc2626",
  }),
  shape("vline", "Zone Divider", "เส้นแบ่งโซน (แนวตั้ง)", "vline", 24, 300, "", {
    stroke: "#dc2626",
    strokeStyle: "dashed",
    strokeWidth: 1.5,
  }),
];

export const SYMBOL_MAP: Record<string, SymbolDef> = Object.fromEntries(SYMBOLS.map((s) => [s.key, s]));

/** Legacy keys from the first release → new keys */
const ALIASES: Record<string, string> = {
  store: "store-in",
  "kanban-box": "kanban-box",
  "computer": "computer",
};

export function getSymbol(key: string): SymbolDef {
  return SYMBOL_MAP[key] ?? SYMBOL_MAP[ALIASES[key] ?? ""] ?? SYMBOL_MAP.process;
}

/* ------------------------------------------------------------------ */
/* shapes                                                              */
/* ------------------------------------------------------------------ */

export function isOpenShape(s?: ShapeKind) {
  return s === "line" || s === "double-arrow" || s === "vline";
}

/** SVG path for a shape at its real pixel size (stroke stays crisp when resized). */
export function shapePath(s: ShapeKind, w: number, h: number, sw = 2): string {
  const i = sw / 2 + 0.5;
  const W = w - i;
  const H = h - i;
  const cx = w / 2;
  const cy = h / 2;
  switch (s) {
    case "rect":
      return `M${i} ${i} H${W} V${H} H${i} Z`;
    case "round": {
      const r = Math.min(14, w / 5, h / 3);
      return `M${i + r} ${i} H${W - r} Q${W} ${i} ${W} ${i + r} V${H - r} Q${W} ${H} ${W - r} ${H} H${i + r} Q${i} ${H} ${i} ${H - r} V${i + r} Q${i} ${i} ${i + r} ${i} Z`;
    }
    case "circle": {
      const r = Math.min(w, h) / 2 - i;
      return `M${cx - r} ${cy} A${r} ${r} 0 1 0 ${cx + r} ${cy} A${r} ${r} 0 1 0 ${cx - r} ${cy} Z`;
    }
    case "ellipse": {
      const rx = w / 2 - i;
      const ry = h / 2 - i;
      return `M${cx - rx} ${cy} A${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`;
    }
    case "diamond":
      return `M${cx} ${i} L${W} ${cy} L${cx} ${H} L${i} ${cy} Z`;
    case "triangle":
      return `M${cx} ${i} L${W} ${H} L${i} ${H} Z`;
    case "hexagon": {
      const k = Math.min(w * 0.22, h * 0.5);
      return `M${i + k} ${i} L${W - k} ${i} L${W} ${cy} L${W - k} ${H} L${i + k} ${H} L${i} ${cy} Z`;
    }
    case "parallelogram": {
      const k = Math.min(w * 0.2, h);
      return `M${i + k} ${i} L${W} ${i} L${W - k} ${H} L${i} ${H} Z`;
    }
    case "burst": {
      const n = 14;
      const rx = w / 2 - i;
      const ry = h / 2 - i;
      const pts: string[] = [];
      for (let k = 0; k < n * 2; k++) {
        const a = (Math.PI * k) / n - Math.PI / 2;
        const f = k % 2 === 0 ? 1 : 0.72;
        pts.push(`${(cx + Math.cos(a) * rx * f).toFixed(1)} ${(cy + Math.sin(a) * ry * f).toFixed(1)}`);
      }
      return `M${pts.join(" L")} Z`;
    }
    case "bubble": {
      const bh = h * 0.76;
      const r = Math.min(12, w / 6, bh / 3);
      const tx = Math.max(i + r + 4, w * 0.22);
      return `M${i + r} ${i} H${W - r} Q${W} ${i} ${W} ${i + r} V${bh - r} Q${W} ${bh} ${W - r} ${bh} H${tx + 18} L${tx - 2} ${H} L${tx + 4} ${bh} H${i + r} Q${i} ${bh} ${i} ${bh - r} V${i + r} Q${i} ${i} ${i + r} ${i} Z`;
    }
    case "document":
      return `M${i} ${i} H${W} V${h * 0.8} C${w * 0.78} ${h * 0.66} ${w * 0.64} ${H} ${w * 0.46} ${h * 0.88} C${w * 0.3} ${h * 0.78} ${w * 0.18} ${h * 0.95} ${i} ${h * 0.9} Z`;
    case "cylinder": {
      const ry = Math.min(h * 0.14, 14);
      return `M${i} ${i + ry} A${cx - i} ${ry} 0 0 1 ${W} ${i + ry} V${H - ry} A${cx - i} ${ry} 0 0 1 ${i} ${H - ry} Z M${i} ${i + ry} A${cx - i} ${ry} 0 0 0 ${W} ${i + ry}`;
    }
    case "block-arrow": {
      const head = Math.min(w * 0.35, h);
      return `M${i} ${h * 0.3} H${W - head} V${i} L${W} ${cy} L${W - head} ${H} V${h * 0.7} H${i} Z`;
    }
    case "line":
      return `M${i} ${cy} H${W}`;
    case "double-arrow": {
      const a = Math.min(12, w / 4);
      return `M${i} ${cy} H${W} M${i + a} ${cy - a * 0.6} L${i} ${cy} L${i + a} ${cy + a * 0.6} M${W - a} ${cy - a * 0.6} L${W} ${cy} L${W - a} ${cy + a * 0.6}`;
    }
    case "vline":
      return `M${cx} ${i} V${H}`;
  }
}

export function dashFor(style: StrokeStyle | undefined, sw: number): string | undefined {
  if (style === "dashed") return `${sw * 4} ${sw * 2.5}`;
  if (style === "dotted") return `${Math.max(1, sw * 0.4)} ${sw * 2.2}`;
  return undefined;
}

/* ------------------------------------------------------------------ */
/* rendering helpers                                                   */
/* ------------------------------------------------------------------ */

/** The SVG artwork of an icon symbol (unique ids per instance). */
export function SymbolArt({ def, color, className }: { def: SymbolDef; color?: string; className?: string }) {
  const u = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  if (def.imageUrl) {
    return (
      <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" className={className} aria-hidden>
        <image href={def.imageUrl} x={0} y={0} width={100} height={100} preserveAspectRatio="xMidYMid meet" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" className={className} aria-hidden>
      {def.draw?.(color ?? def.color, u)}
    </svg>
  );
}

/** Small preview used by palette, legend & tokens */
export function SymbolPreview({ def, size = 44 }: { def: SymbolDef; size?: number }) {
  const u = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  if (def.imageUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={def.imageUrl} alt="" width={size} height={size} className="object-contain" style={{ width: size, height: size }} />;
  }
  if (def.draw) {
    return (
      <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden>
        {def.draw(def.color, u)}
      </svg>
    );
  }
  const c = def.color;
  if (def.kind === "shape" && def.shape) {
    const d = def.defaults ?? {};
    const sw = 4;
    const open = isOpenShape(def.shape);
    return (
      <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden>
        <g transform={def.shape === "vline" ? "" : "translate(4 14) scale(0.92 0.72)"}>
          <path
            d={shapePath(def.shape, 100, 100, sw)}
            fill={open ? "none" : (d.fill as string) ?? "#fff"}
            stroke={(d.stroke as string) ?? c}
            strokeWidth={sw}
            strokeDasharray={dashFor(d.strokeStyle as StrokeStyle, sw)}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden>
      {def.kind === "process" && (
        <>
          <rect x={8} y={18} width={84} height={66} rx={4} fill="#fff" stroke={c} strokeWidth={4} />
          <rect x={8} y={18} width={84} height={20} rx={4} fill={c} />
          <path d="M18 52 H82 M18 66 H82" stroke={c} strokeWidth={3} />
        </>
      )}
      {def.kind === "process-line" && (
        <>
          <rect x={6} y={24} width={88} height={52} fill="#fff" stroke={c} strokeWidth={4} />
          <path d="M24 24 V76 M42 24 V76 M60 24 V76 M78 24 V76" stroke={c} strokeWidth={3} />
        </>
      )}
      {def.kind === "area" && (
        <rect x={8} y={18} width={84} height={66} rx={6} fill={tint(c, "10")} stroke={c} strokeWidth={4} strokeDasharray="10 6" />
      )}
      {def.kind === "data" && (
        <>
          <rect x={8} y={14} width={84} height={72} fill="#fff" stroke={c} strokeWidth={4} strokeDasharray="4 4" />
          <path d="M18 30 H82 M18 44 H82 M18 58 H82 M18 72 H70" stroke={c} strokeWidth={4} strokeLinecap="round" />
        </>
      )}
      {def.kind === "text" &&
        (def.key === "data-note" ? (
          <>
            <rect x={8} y={14} width={84} height={72} fill="#fff" stroke={c} strokeWidth={4} strokeDasharray="2 6" strokeLinecap="round" />
            <path d="M18 30 H74 M18 44 H64 M18 58 H70 M18 72 H56" stroke={c} strokeWidth={5} strokeLinecap="round" />
          </>
        ) : (
          T(50, 52, "Aa", 44, c, 800)
        ))}
    </svg>
  );
}
