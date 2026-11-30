import { getSymbol } from "./symbols";
import type { MifcNode } from "./types";

export interface LeadTimeColumn {
  nodeId: string;
  label: string;
  shift: string;
  workingTimeText: string;
  infoLT: number;
  processLT: number;
  stockLT: number;
  totalLT: number;
}

export interface LeadTimeSummary {
  columns: LeadTimeColumn[];
  totalInfo: number;
  totalProcess: number;
  totalStock: number;
  total: number;
  totalDays: number;
  /** Value added ratio = process LT / total LT (0..1) */
  valueAddedRatio: number;
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

export function isLeadTimeNode(n: MifcNode): boolean {
  if (typeof n.data.includeInLeadTime === "boolean") return n.data.includeInLeadTime;
  const def = getSymbol(n.data.symbol);
  return def.kind === "process" || def.kind === "process-line" || def.key === "process-box";
}

export function computeLeadTime(nodes: MifcNode[], minutesPerDay = 450): LeadTimeSummary {
  const columns = nodes
    .filter(isLeadTimeNode)
    .slice()
    .sort((a, b) => a.position.x - b.position.x || a.position.y - b.position.y)
    .map<LeadTimeColumn>((n) => {
      const lt = n.data.leadTime ?? {};
      const infoLT = num(lt.infoLT);
      const processLT = num(lt.processLT);
      const stockLT = num(lt.stockLT);
      return {
        nodeId: n.id,
        label: n.data.label,
        shift: lt.shift ?? n.data.subLabel ?? "",
        workingTimeText: lt.workingTimeText ?? "",
        infoLT,
        processLT,
        stockLT,
        totalLT: infoLT + processLT + stockLT,
      };
    });
  const totalInfo = columns.reduce((s, c) => s + c.infoLT, 0);
  const totalProcess = columns.reduce((s, c) => s + c.processLT, 0);
  const totalStock = columns.reduce((s, c) => s + c.stockLT, 0);
  const total = totalInfo + totalProcess + totalStock;
  return {
    columns,
    totalInfo,
    totalProcess,
    totalStock,
    total,
    totalDays: minutesPerDay > 0 ? total / minutesPerDay : 0,
    valueAddedRatio: total > 0 ? totalProcess / total : 0,
  };
}

export const fmt = (v: number, digits = 2) =>
  v.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: 0 });
