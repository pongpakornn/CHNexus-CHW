import { describe, expect, it } from "vitest";
import { createEdge, createNode, parseFlow, serializeFlow } from "./flow";
import { computeLeadTime } from "./leadtime";
import { autoNumber, compactSequence, getSequence, getStepGroups, moveStep, runWithPrevious, setInSequence, validateFlow } from "./sequence";
import { DEFAULT_SETTINGS, type MifcEdge } from "./types";

function setup() {
  const a = createNode("supplier", { x: 0, y: 0 });
  const b = createNode("process", { x: 300, y: 0 });
  const c = createNode("process", { x: 600, y: 0 });
  const d = createNode("customer", { x: 900, y: 0 });
  const e1 = createEdge(b.id, c.id, "material-push", null);
  const e2 = createEdge(a.id, b.id, "transport", null);
  const e3 = createEdge(c.id, d.id, "material-flow", null);
  return { nodes: [a, b, c, d], edges: [e1, e2, e3], a, b, c, d, e1, e2, e3 };
}

describe("sequence", () => {
  it("auto-numbers following the graph from the left-most start node", () => {
    const { nodes, edges, e1, e2, e3 } = setup();
    const numbered = autoNumber(nodes, edges);
    const order = (id: string) => numbered.find((e) => e.id === id)!.data!.order;
    expect(order(e2.id)).toBe(1);
    expect(order(e1.id)).toBe(2);
    expect(order(e3.id)).toBe(3);
    expect(getSequence(numbered).map((e) => e.id)).toEqual([e2.id, e1.id, e3.id]);
  });

  it("gives branches leaving the same point the same step (run together)", () => {
    const { nodes, a, b, c, d } = setup();
    const edges = [createEdge(a.id, b.id, "transport", null), createEdge(b.id, c.id, "material-flow", null), createEdge(b.id, d.id, "material-flow", null)];
    const numbered = autoNumber(nodes, edges);
    expect(numbered.map((e) => e.data!.order)).toEqual([1, 2, 2]);
    expect(getStepGroups(numbered).map((g) => g.length)).toEqual([1, 2]);
    // split one branch out and join it back
    const split = runWithPrevious(numbered, edges[2].id, false);
    expect(getStepGroups(split).map((g) => g.length)).toEqual([1, 1, 1]);
    const joined = runWithPrevious(split, edges[2].id, true);
    expect(getStepGroups(joined).map((g) => g.length)).toEqual([1, 2]);
    // moving an edge out of a group splits it
    const moved = moveStep(joined, edges[2].id, -1);
    expect(getStepGroups(moved).map((g) => g.map((e) => e.id))).toEqual([[edges[0].id], [edges[2].id], [edges[1].id]]);
  });

  it("handles cycles without looping forever", () => {
    const { nodes, a, b } = setup();
    const edges = [createEdge(a.id, b.id, "kanban", null), createEdge(b.id, a.id, "kanban", null)];
    const numbered = autoNumber(nodes, edges);
    expect(numbered.map((e) => e.data!.order).sort()).toEqual([1, 2]);
    expect(compactSequence(numbered.map((e) => ({ ...e, data: { ...e.data!, order: 7 } }))).map((e) => e.data!.order)).toEqual([1, 1]);
  });

  it("moves steps and compacts gaps", () => {
    const { nodes, edges, e1, e2 } = setup();
    let s = autoNumber(nodes, edges);
    s = moveStep(s, e1.id, -1);
    expect(getSequence(s)[0].id).toBe(e1.id);
    expect(getSequence(s)[1].id).toBe(e2.id);
    s = setInSequence(s, e1.id, false);
    expect(getSequence(s).map((e) => e.data!.order)).toEqual([1, 2]);
    s = setInSequence(s, e1.id, true);
    expect(getSequence(s).at(-1)!.id).toBe(e1.id);
    const gapped: MifcEdge[] = s.map((e, i) => ({ ...e, data: { ...e.data!, order: (i + 1) * 5 } }));
    expect(compactSequence(gapped).map((e) => e.data!.order).sort()).toEqual([1, 2, 3]);
  });

  it("validates missing sequence, duplicates and lonely nodes", () => {
    const { nodes, edges } = setup();
    expect(validateFlow(nodes, edges).some((i) => i.level === "error")).toBe(true);
    const numbered = autoNumber(nodes, edges);
    expect(validateFlow(nodes, numbered).filter((i) => i.level === "error")).toHaveLength(0);
    const together = numbered.map((e) => ({ ...e, data: { ...e.data!, order: 1 } }));
    expect(validateFlow(nodes, together).some((i) => i.message.includes("พร้อมกัน"))).toBe(true);
    const gap = numbered.map((e, i) => ({ ...e, data: { ...e.data!, order: i * 3 + 1 } }));
    expect(validateFlow(nodes, gap).some((i) => i.message.includes("ไม่ต่อเนื่อง"))).toBe(true);
    const lonely = [...nodes, createNode("operator", { x: 0, y: 500 })];
    expect(validateFlow(lonely, numbered).some((i) => i.level === "info")).toBe(true);
    expect(validateFlow([], []).some((i) => i.level === "error")).toBe(true);
  });
});

describe("lead time", () => {
  it("sums process nodes ordered by x position", () => {
    const { b, c, nodes } = setup();
    b.data.leadTime = { infoLT: 10, processLT: 20, stockLT: 100 };
    c.data.leadTime = { infoLT: 5, processLT: 40, stockLT: 0 };
    c.position.x = -100; // c is now left of b
    const lt = computeLeadTime(nodes, 450);
    expect(lt.columns.map((x) => x.nodeId)).toEqual([c.id, b.id]);
    expect(lt.total).toBe(175);
    expect(lt.totalProcess).toBe(60);
    expect(lt.totalDays).toBeCloseTo(175 / 450);
    expect(lt.valueAddedRatio).toBeCloseTo(60 / 175);
  });
});

describe("flow serialization", () => {
  it("round-trips and drops dangling edges / transient state", () => {
    const { nodes, edges } = setup();
    nodes[0].selected = true;
    const json = serializeFlow(nodes, autoNumber(nodes, edges), DEFAULT_SETTINGS, { x: 1, y: 2, zoom: 1 });
    const doc = parseFlow(json);
    expect(doc.nodes).toHaveLength(4);
    expect(doc.edges).toHaveLength(3);
    expect(doc.nodes[0].selected).toBeUndefined();
    expect(doc.meta.viewport).toEqual({ x: 1, y: 2, zoom: 1 });

    const broken = JSON.parse(json);
    broken.nodes.pop();
    expect(parseFlow(JSON.stringify(broken)).edges).toHaveLength(2);
    expect(parseFlow("not json").nodes).toHaveLength(0);
    expect(parseFlow(null).meta.settings.stepDurationMs).toBe(DEFAULT_SETTINGS.stepDurationMs);
  });
});
