"use client";
import { useId } from "react";
import { getSymbol, SymbolPreview, type SymbolDef } from "./symbols";
import type { EdgeKind, TokenKind } from "./types";

export interface TokenDef {
  kind: TokenKind;
  name: string;
  nameTh: string;
  /** symbol used as artwork; undefined = drawn dot */
  symbol?: string;
}

export const TOKENS: TokenDef[] = [
  { kind: "auto", name: "Auto (by line type)", nameTh: "อัตโนมัติ (ตามประเภทเส้น)" },
  { kind: "box", name: "Parts box", nameTh: "กล่องชิ้นงาน", symbol: "box-stack" },
  { kind: "operator", name: "Worker walking", nameTh: "คนเดิน", symbol: "worker" },
  { kind: "worker-carry", name: "Worker carrying", nameTh: "คนยกของ", symbol: "worker-carry" },
  { kind: "worker-cart", name: "Hand cart", nameTh: "คนเข็นรถ", symbol: "worker-cart" },
  { kind: "tugger", name: "Hand pallet", nameTh: "รถลากพาเลท", symbol: "tugger" },
  { kind: "forklift", name: "Forklift", nameTh: "โฟล์คลิฟท์", symbol: "forklift" },
  { kind: "truck", name: "Truck", nameTh: "รถบรรทุก", symbol: "truck" },
  { kind: "kanban", name: "Kanban card", nameTh: "การ์ดคัมบัง", symbol: "pw-kb" },
  { kind: "document", name: "Document", nameTh: "เอกสาร", symbol: "document" },
  { kind: "signal", name: "Electronic signal", nameTh: "สัญญาณอิเล็กทรอนิกส์" },
  { kind: "dot", name: "Dot", nameTh: "จุดวงกลม" },
  { kind: "none", name: "None", nameTh: "ไม่มี (เส้นวิ่งอย่างเดียว)" },
];

export const TOKEN_MAP = Object.fromEntries(TOKENS.map((t) => [t.kind, t])) as Record<TokenKind, TokenDef>;

const AUTO: Record<EdgeKind, TokenKind> = {
  "material-push": "box",
  "material-flow": "box",
  withdrawal: "worker-cart",
  transport: "truck",
  "info-manual": "document",
  "info-electronic": "signal",
  kanban: "kanban",
};

export function resolveToken(token: TokenKind | undefined, kind: EdgeKind | undefined): TokenKind {
  if (!token || token === "auto") return AUTO[kind ?? "material-flow"] ?? "dot";
  return token;
}

/** Token artwork centred on (0,0), about `size` px wide. Used inside the edge SVG. */
export function TokenArt({ token, color, size = 40 }: { token: TokenKind; color: string; size?: number }) {
  const u = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const def = TOKEN_MAP[token];
  if (token === "none") return null;
  if (token === "dot" || !def?.symbol) {
    const lightning = token === "signal";
    return (
      <g>
        <circle r={size * 0.42} fill={color} opacity={0.18} />
        <circle r={size * 0.27} fill={lightning ? "#7c3aed" : "#e53935"} stroke="#fff" strokeWidth={2.5} />
        {lightning && <path d="M2 -7 L-4 1 H1 L-2 7 L5 -2 H0 Z" fill="#fff" />}
      </g>
    );
  }
  const sym = getSymbol(def.symbol);
  const s = size;
  return (
    <g>
      <ellipse cx={0} cy={s * 0.46} rx={s * 0.42} ry={s * 0.1} fill="#0f172a" opacity={0.18} />
      <circle r={s * 0.62} fill="#fff" opacity={0.92} stroke={color} strokeOpacity={0.35} strokeWidth={1.5} />
      <svg x={-s / 2} y={-s / 2} width={s} height={s} viewBox="0 0 100 100" overflow="visible">
        {sym.draw?.(sym.color, u)}
      </svg>
    </g>
  );
}

/** Any symbol as the runner (centred on 0,0): image tools via imageUrl, others via their preview art */
export function SymbolToken({ def, color, size = 40 }: { def: SymbolDef; color: string; size?: number }) {
  const s = size;
  return (
    <g>
      <ellipse cx={0} cy={s * 0.46} rx={s * 0.42} ry={s * 0.1} fill="#0f172a" opacity={0.18} />
      <circle r={s * 0.62} fill="#fff" opacity={0.92} stroke={color} strokeOpacity={0.35} strokeWidth={1.5} />
      {def.imageUrl ? (
        <image href={def.imageUrl} x={-s / 2} y={-s / 2} width={s} height={s} preserveAspectRatio="xMidYMid meet" />
      ) : (
        <g transform={`translate(${-s / 2} ${-s / 2})`}>
          <SymbolPreview def={def} size={s} />
        </g>
      )}
    </g>
  );
}

/** Same artwork as a standalone small icon (inspector previews) */
export function TokenIcon({ token, size = 26 }: { token: TokenKind; size?: number }) {
  return (
    <svg width={size} height={size} viewBox={`${-size / 2 - 4} ${-size / 2 - 4} ${size + 8} ${size + 8}`} aria-hidden>
      {token === "auto" ? (
        <text textAnchor="middle" dominantBaseline="central" fontSize={size * 0.5} fontWeight={800} fill="#64748b">
          A
        </text>
      ) : (
        <TokenArt token={token} color="#64748b" size={size * 0.9} />
      )}
    </svg>
  );
}
