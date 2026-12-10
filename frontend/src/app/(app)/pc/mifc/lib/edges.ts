import type { EdgeKind, PathStyle } from "./types";

export interface EdgeKindDef {
  kind: EdgeKind;
  name: string;
  nameTh: string;
  color: string;
  width: number;
  dash?: string;
  path: PathStyle;
  /** Material = physical goods, info = information */
  group: "material" | "info";
}

export const EDGE_KINDS: EdgeKindDef[] = [
  { kind: "material-push", name: "Push (Material)", nameTh: "ผลักงาน (Push ลายทาง)", color: "#111827", width: 5, dash: "12 6", path: "smoothstep", group: "material" },
  { kind: "material-flow", name: "Material Flow", nameTh: "การไหลของวัสดุ (เส้นทึบ)", color: "#111827", width: 4, path: "smoothstep", group: "material" },
  { kind: "withdrawal", name: "Withdrawal (Pull)", nameTh: "ดึงงาน / เบิก (Pull)", color: "#16a34a", width: 4, path: "bezier", group: "material" },
  { kind: "transport", name: "Transportation", nameTh: "การขนส่ง", color: "#15803d", width: 6, path: "smoothstep", group: "material" },
  { kind: "info-manual", name: "Information Flow", nameTh: "ข้อมูล (เส้นประ)", color: "#1d4ed8", width: 2.5, dash: "9 6", path: "smoothstep", group: "info" },
  { kind: "info-electronic", name: "Electronic Information", nameTh: "ข้อมูลอิเล็กทรอนิกส์", color: "#7c3aed", width: 2, path: "straight", group: "info" },
  { kind: "kanban", name: "Kanban Flow", nameTh: "การไหลของคัมบัง", color: "#ea580c", width: 2.5, dash: "12 4 3 4", path: "smoothstep", group: "info" },
];

export const EDGE_KIND_MAP = Object.fromEntries(EDGE_KINDS.map((e) => [e.kind, e])) as Record<EdgeKind, EdgeKindDef>;

export function getEdgeKind(kind: EdgeKind | undefined): EdgeKindDef {
  return EDGE_KIND_MAP[kind ?? "material-flow"] ?? EDGE_KIND_MAP["material-flow"];
}

/** Builds a zig-zag (lightning) path for electronic information flow. */
export function zigzagPath(sx: number, sy: number, tx: number, ty: number): string {
  const dx = tx - sx;
  const dy = ty - sy;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;
  const amp = Math.min(14, len / 8);
  const a = 0.38;
  const b = 0.62;
  const p1 = { x: sx + dx * a, y: sy + dy * a };
  const p2 = { x: sx + dx * 0.5 + px * amp, y: sy + dy * 0.5 + py * amp };
  const p3 = { x: sx + dx * 0.5 - px * amp, y: sy + dy * 0.5 - py * amp };
  const p4 = { x: sx + dx * b, y: sy + dy * b };
  return `M ${sx},${sy} L ${p1.x},${p1.y} L ${p2.x},${p2.y} L ${p3.x},${p3.y} L ${p4.x},${p4.y} L ${tx},${ty}`;
}
