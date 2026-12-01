import type { Edge, Node } from "@xyflow/react";

export type ChartType = "Initial" | "Before" | "After" | "Future";
export type ChartStatus = "Draft" | "Active";

export const CHART_TYPES: ChartType[] = ["Initial", "Before", "After", "Future"];

export interface ChartSummary {
  id: number;
  code: string;
  name: string;
  lineName: string | null;
  partNo: string | null;
  partName: string | null;
  customer?: string | null;
  chartType: ChartType;
  status: ChartStatus;
  description: string | null;
  nodeCount: number;
  edgeCount: number;
  version: number;
  createdBy: string;
  createdAt: string;
  updatedBy: string;
  updatedAt: string;
}

export interface ChartDetail extends ChartSummary {
  flowJson: string | null;
}

export interface ChartInput {
  code?: string;
  name: string;
  lineName?: string;
  partNo?: string;
  partName?: string;
  customer?: string;
  chartType?: ChartType;
  description?: string;
}

export interface ChartHistoryItem {
  id: number;
  version: number;
  action: string;
  changedBy: string;
  changedAt: string;
}

/* ---------- Flow (diagram) ---------- */

export interface DataField {
  key: string;
  value: string;
}

export interface LeadTimeData {
  shift?: string;
  workingTimeText?: string;
  infoLT?: number;
  processLT?: number;
  stockLT?: number;
}

export type StrokeStyle = "solid" | "dashed" | "dotted";
export type TextAlign = "left" | "center" | "right";

export interface MifcNodeData extends Record<string, unknown> {
  symbol: string;
  label: string;
  subLabel?: string;
  /** accent color (icons, process header) */
  color?: string;
  /** shapes / text boxes */
  fill?: string;
  stroke?: string;
  strokeStyle?: StrokeStyle;
  strokeWidth?: number;
  textColor?: string;
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  align?: TextAlign;
  /** process line: station names shown as vertical columns */
  stations?: string[];
  fields?: DataField[];
  leadTime?: LeadTimeData;
  includeInLeadTime?: boolean;
}

export type EdgeKind =
  | "material-push"
  | "material-flow"
  | "withdrawal"
  | "info-manual"
  | "info-electronic"
  | "kanban"
  | "transport";

export type PathStyle = "smoothstep" | "bezier" | "straight";

/** What travels along the line during Run */
export type TokenKind =
  | "auto"
  | "none"
  | "dot"
  | "box"
  | "operator"
  | "worker-cart"
  | "worker-carry"
  | "forklift"
  | "tugger"
  | "truck"
  | "kanban"
  | "document"
  | "signal";

export type ArrowHeads = "end" | "both" | "none";

export interface MifcEdgeData extends Record<string, unknown> {
  kind: EdgeKind;
  label?: string;
  /** step number; edges with the same number run at the same time */
  order?: number | null;
  color?: string;
  pathStyle?: PathStyle;
  durationMs?: number;
  token?: TokenKind;
  /** any symbol (built-in / custom MIFC TOOLS key) as the runner; wins over `token` */
  tokenSymbol?: string;
  /** runner size in px (default 40) */
  tokenSize?: number;
  dash?: "auto" | StrokeStyle;
  width?: number;
  arrows?: ArrowHeads;
}

export type MifcNode = Node<MifcNodeData, "mifc">;
export type MifcEdge = Edge<MifcEdgeData, "mifc">;

export interface FlowSettings {
  stepDurationMs: number;
  loopDelayMs: number;
  showGrid: boolean;
  /** Working minutes per day used to convert total lead time into days */
  minutesPerDay: number;
  /** moving dots on every line in view mode */
  ambientFlow: boolean;
}

export interface FlowDocument {
  schema: 1;
  nodes: MifcNode[];
  edges: MifcEdge[];
  meta: {
    settings: FlowSettings;
    viewport?: { x: number; y: number; zoom: number };
    savedAt?: string;
  };
}

export const DEFAULT_SETTINGS: FlowSettings = {
  stepDurationMs: 2200,
  loopDelayMs: 1500,
  showGrid: true,
  minutesPerDay: 450,
  ambientFlow: true,
};
