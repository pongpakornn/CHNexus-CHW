import { getSymbol } from "./symbols";
import type { MifcEdge, MifcNode } from "./types";

export interface FlowIssue {
  level: "error" | "warning" | "info";
  message: string;
  refId?: string;
}

const hasOrder = (e: MifcEdge) => typeof e.data?.order === "number" && (e.data.order as number) > 0;

/** Edges that take part in the run sequence, in play order. */
export function getSequence(edges: MifcEdge[]): MifcEdge[] {
  return edges
    .filter(hasOrder)
    .slice()
    .sort((a, b) => (a.data!.order as number) - (b.data!.order as number) || a.id.localeCompare(b.id));
}

/** Groups of edges that run together (same order number), in play order. */
export function getStepGroups(edges: MifcEdge[]): MifcEdge[][] {
  const groups: MifcEdge[][] = [];
  let last: number | null = null;
  for (const e of getSequence(edges)) {
    const o = e.data!.order as number;
    if (o !== last) groups.push([]);
    groups[groups.length - 1].push(e);
    last = o;
  }
  return groups;
}

function renumber(edges: MifcEdge[], groups: string[][]): MifcEdge[] {
  const map = new Map<string, number>();
  groups.filter((g) => g.length).forEach((g, i) => g.forEach((id) => map.set(id, i + 1)));
  return edges.map((e) => (map.has(e.id) ? { ...e, data: { ...e.data!, order: map.get(e.id)! } } : e));
}

/** Re-numbers steps to 1..n without gaps; edges sharing a number keep sharing it. */
export function compactSequence(edges: MifcEdge[]): MifcEdge[] {
  return renumber(edges, getStepGroups(edges).map((g) => g.map((e) => e.id)));
}

/**
 * Moves a step up (-1) or down (+1). An edge that runs together with others is first
 * split out into its own step next to its group.
 */
export function moveStep(edges: MifcEdge[], edgeId: string, dir: -1 | 1): MifcEdge[] {
  const groups = getStepGroups(edges).map((g) => g.map((e) => e.id));
  const gi = groups.findIndex((g) => g.includes(edgeId));
  if (gi < 0) return compactSequence(edges);
  if (groups[gi].length > 1) {
    groups[gi] = groups[gi].filter((id) => id !== edgeId);
    groups.splice(dir < 0 ? gi : gi + 1, 0, [edgeId]);
  } else {
    const j = gi + dir;
    if (j < 0 || j >= groups.length) return compactSequence(edges);
    [groups[gi], groups[j]] = [groups[j], groups[gi]];
  }
  return renumber(edges, groups);
}

/** Makes an edge run at the same time as the previous step (or splits it out again). */
export function runWithPrevious(edges: MifcEdge[], edgeId: string, together: boolean): MifcEdge[] {
  const groups = getStepGroups(edges).map((g) => g.map((e) => e.id));
  const gi = groups.findIndex((g) => g.includes(edgeId));
  if (gi < 0) return edges;
  if (together) {
    if (gi === 0 && groups[gi].length === 1) return edges;
    if (groups[gi].length > 1) return edges; // already together
    groups.splice(gi, 1);
    groups[gi - 1].push(edgeId);
  } else {
    if (groups[gi].length === 1) return edges;
    groups[gi] = groups[gi].filter((id) => id !== edgeId);
    groups.splice(gi + 1, 0, [edgeId]);
  }
  return renumber(edges, groups);
}

/** Puts an edge at the end of the sequence (or removes it when include=false). */
export function setInSequence(edges: MifcEdge[], edgeId: string, include: boolean): MifcEdge[] {
  const max = getSequence(edges).reduce((m, e) => Math.max(m, e.data!.order as number), 0);
  const next = edges.map((e) =>
    e.id === edgeId ? { ...e, data: { ...e.data!, order: include ? max + 1 : null } } : e,
  );
  return compactSequence(next);
}

/**
 * Numbers every connection following the graph: starts at nodes that have outgoing
 * but no incoming connections (left-most first) and walks breadth-first.
 */
export function autoNumber(nodes: MifcNode[], edges: MifcEdge[]): MifcEdge[] {
  if (edges.length === 0) return edges;
  const pos = new Map(nodes.map((n) => [n.id, n.position]));
  const byPos = (a: string, b: string) => {
    const pa = pos.get(a) ?? { x: 0, y: 0 };
    const pb = pos.get(b) ?? { x: 0, y: 0 };
    return pa.x - pb.x || pa.y - pb.y;
  };
  const outgoing = new Map<string, MifcEdge[]>();
  const incoming = new Set<string>();
  for (const e of edges) {
    if (!outgoing.has(e.source)) outgoing.set(e.source, []);
    outgoing.get(e.source)!.push(e);
    incoming.add(e.target);
  }
  for (const list of outgoing.values()) list.sort((a, b) => byPos(a.target, b.target));

  let starts = [...outgoing.keys()].filter((id) => !incoming.has(id)).sort(byPos);
  if (starts.length === 0) starts = [[...outgoing.keys()].sort(byPos)[0]];

  const order = new Map<string, number>();
  const visitedNodes = new Set<string>();
  const queue = [...starts];
  let n = 0;
  while (queue.length) {
    const id = queue.shift()!;
    if (visitedNodes.has(id)) continue;
    visitedNodes.add(id);
    const out = (outgoing.get(id) ?? []).filter((e) => !order.has(e.id));
    if (out.length) {
      n++;
      // branches leaving the same point run at the same time
      for (const e of out) order.set(e.id, n);
    }
    for (const e of outgoing.get(id) ?? []) if (!visitedNodes.has(e.target)) queue.push(e.target);
    if (queue.length === 0) {
      // pick up disconnected sub-graphs
      const rest = [...outgoing.keys()].filter((k) => !visitedNodes.has(k)).sort(byPos);
      if (rest.length) queue.push(rest[0]);
    }
  }
  for (const e of edges) if (!order.has(e.id)) order.set(e.id, ++n);
  return edges.map((e) => ({ ...e, data: { ...e.data!, order: order.get(e.id)! } }));
}

/** Checks the diagram before a test run / save. */
export function validateFlow(nodes: MifcNode[], edges: MifcEdge[]): FlowIssue[] {
  const issues: FlowIssue[] = [];
  const nodeIds = new Set(nodes.map((n) => n.id));
  const seq = getSequence(edges);

  if (nodes.length === 0) issues.push({ level: "error", message: "ยังไม่มีสัญลักษณ์บน Canvas" });
  if (edges.length === 0 && nodes.length > 0)
    issues.push({ level: "error", message: "ยังไม่มีลูกศรเชื่อมโยง (ลากจากจุดเชื่อมของสัญลักษณ์หนึ่งไปอีกสัญลักษณ์หนึ่ง)" });
  else if (seq.length === 0 && edges.length > 0)
    issues.push({ level: "error", message: "ยังไม่ได้กำหนดลำดับ Flow — กด 'เรียงลำดับอัตโนมัติ' หรือกำหนดลำดับที่ลูกศร" });

  for (const e of edges) {
    if (!nodeIds.has(e.source) || !nodeIds.has(e.target))
      issues.push({ level: "error", message: `ลูกศร ${e.id} เชื่อมกับสัญลักษณ์ที่ถูกลบไปแล้ว`, refId: e.id });
    if (e.source === e.target)
      issues.push({ level: "warning", message: `ลูกศรชี้กลับเข้าตัวเอง (${e.id})`, refId: e.id });
  }

  const groups = getStepGroups(edges);
  groups.forEach((g, i) => {
    const o = g[0].data!.order as number;
    if (o !== i + 1)
      issues.push({ level: "warning", message: `ลำดับไม่ต่อเนื่อง (ควรเป็น ${i + 1} แต่เป็น ${o}) — กด "เรียงอัตโนมัติ" หรือจัดลำดับใหม่`, refId: g[0].id });
  });
  const together = groups.filter((g) => g.length > 1);
  if (together.length)
    issues.push({ level: "info", message: `มี ${together.length} ขั้นตอนที่วิ่งพร้อมกันหลายเส้น (ขั้นที่ ${together.map((g) => g[0].data!.order).join(", ")})` });

  const unsequenced = edges.filter((e) => !hasOrder(e)).length;
  if (unsequenced > 0 && seq.length > 0)
    issues.push({ level: "info", message: `มีลูกศร ${unsequenced} เส้นที่ไม่อยู่ในลำดับ Flow (จะไม่เคลื่อนไหวตอน Run)` });

  const connected = new Set<string>();
  edges.forEach((e) => {
    connected.add(e.source);
    connected.add(e.target);
  });
  const lonely = nodes.filter(
    (n) => !connected.has(n.id) && !["area", "text", "data"].includes(getSymbol(n.data.symbol).kind),
  );
  if (lonely.length > 0)
    issues.push({ level: "info", message: `มีสัญลักษณ์ ${lonely.length} ตัวที่ยังไม่ได้เชื่อมโยง: ${lonely.slice(0, 4).map((n) => n.data.label).join(", ")}${lonely.length > 4 ? "…" : ""}` });

  return issues;
}

export function hasBlockingIssues(issues: FlowIssue[]) {
  return issues.some((i) => i.level === "error");
}
