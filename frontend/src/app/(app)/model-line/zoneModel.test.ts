import { describe, expect, it } from "vitest";
import { MACHINES } from "./catalog";
import { cornerTo, shapeOfBox } from "./shape";
import { draftOf, driftOf, editPoint, flowParts, flowPath, flowStep, machinesIn, mergeMachines, ownersOf, PLACES, setGroup, toEngineZones, toggleMachine, zoneUnder, type Area, type FlowPoint, type ModelZone, type ZoneMachine } from "./zoneModel";

const A = "AC-440-02"; // F3, next to B
const B = "AC-440-04";
const FAR = "AC-440-22"; // F1
const around = (ids: string[], stationId: number | null = null): Area => {
  const p = ids.map((i) => PLACES.get(i)!);
  return { stationId, x0: Math.min(...p.map((q) => q.x)) - 0.2, x1: Math.max(...p.map((q) => q.x)) + 0.2, z0: Math.min(...p.map((q) => q.z)) - 0.2, z1: Math.max(...p.map((q) => q.z)) + 0.2 };
};
const row = (modelId: string, source: ZoneMachine["source"] = "AREA", stationId: number | null = null): ZoneMachine => ({ modelId, machineCode: modelId, stationId, source });
const zone = (zoneId: number, p: Partial<ModelZone> = {}): ModelZone => ({ zoneId, code: `Z${zoneId}`, name: null, color: null, department: null, active: true, revision: 1, updatedBy: null, updatedDate: null, stations: [], areas: [], machines: [], points: [], flows: [], ...p });
const ids = (r: ZoneMachine[]) => r.filter((m) => m.source !== "REMOVE").map((m) => m.modelId).sort();
const none = new Map();

describe("machines of a zone", () => {
  it("centre = the bounding box centre, also for a turned machine", () => {
    const m = MACHINES.find((x) => x.id === "AC-440-13")!; // rotY 90°, scale 1.4
    expect(PLACES.get(m.id)!.x).toBeCloseTo(m.x + ((m.b[2] + m.b[5]) / 2) * 1.4, 1);
    expect(PLACES.get(m.id)!.z).toBeCloseTo(m.z - ((m.b[0] + m.b[3]) / 2) * 1.4, 1);
    expect(PLACES.get(m.id)!.hw).toBeCloseTo(m.d / 2, 1);
  });

  it("overlapping boxes count a machine once and the smallest box gives its group", () => {
    const big = around([A, B], 1);
    const d = draftOf(zone(1, { areas: [big, around([B], 2)] }));
    const { rows } = mergeMachines(d, none);
    expect(ids(rows).filter((x) => x === B)).toHaveLength(1);
    expect(rows.find((r) => r.modelId === A)!.stationId).toBe(1);
    expect(rows.find((r) => r.modelId === B)!.stationId).toBe(2);
  });

  it("toggle: area machine -> REMOVE -> back · outside machine -> ADD -> gone", () => {
    let d = draftOf(zone(1, { areas: [around([A])] }));
    d = toggleMachine(d, none, A, null);
    expect(mergeMachines(d, none).rows).toEqual([expect.objectContaining({ modelId: A, source: "REMOVE" })]);
    d = toggleMachine(d, none, A, null);
    expect(d.over).toEqual([]);
    d = toggleMachine(d, none, FAR, 7);
    expect(mergeMachines(d, none).rows.find((r) => r.modelId === FAR)).toMatchObject({ source: "ADD", stationId: 7 });
    expect(toggleMachine(d, none, FAR, null).over).toEqual([]);
  });

  it("a machine of another zone comes in only with an explicit move", () => {
    const owners = ownersOf([zone(1), zone(2, { machines: [row(A)] }), zone(3, { machines: [row(B, "REMOVE")] })], 1);
    let d = draftOf(zone(1, { areas: [around([A])] }));
    expect(mergeMachines(d, owners)).toEqual({ rows: [], other: [A] });
    expect(toggleMachine(d, owners, A, null)).toBe(d);
    d = toggleMachine(d, owners, A, null, true);
    expect(d.moves).toEqual([A]);
    expect(ids(mergeMachines(d, owners).rows)).toEqual([A]);
    d = toggleMachine(d, owners, A, null); // taken out again: no move left behind
    expect(d.moves).toEqual([]);
    expect(owners.has(B)).toBe(false);
  });

  it("group by hand wins over the area, the area's own group needs no override", () => {
    const d = draftOf(zone(1, { areas: [around([A], 1)] }));
    const g = setGroup(d, A, 5);
    expect(mergeMachines(g, none).rows).toEqual([expect.objectContaining({ modelId: A, stationId: 5, source: "ADD" })]);
    expect(setGroup(g, A, 1).over).toEqual([]);
  });

  it("drift: new machine in the area, saved machine gone from the model", () => {
    const z = zone(1, { areas: [around([A, B])], machines: machinesIn([around([A, B])]).filter((x) => x !== B).map((x) => row(x)).concat(row("GONE")) });
    expect(driftOf(z, none)).toEqual({ added: [B], missing: ["GONE"] });
    expect(driftOf(zone(1, { areas: z.areas, machines: machinesIn(z.areas).map((x) => row(x)) }), none)).toEqual({ added: [], missing: [] });
  });

  it("engine zones: inactive / empty zones and REMOVE rows stay out", () => {
    const e = toEngineZones([zone(1, { machines: [row(A), row(B, "REMOVE")] }), zone(2), zone(3, { active: false, machines: [row(B)] })]);
    expect(e).toEqual([expect.objectContaining({ id: "db:1", machineIds: [A] })]);
  });

  it("sub zone (named area): never owns a machine or gives a group, goes to the engine as a sub", () => {
    const sub = { ...around([A], 9), name: "SUB 1" };
    expect(machinesIn([sub])).toEqual([]);
    const z = zone(1, { areas: [around([A], 1), sub] });
    expect(mergeMachines(draftOf(z), none).rows.find((r) => r.modelId === A)).toMatchObject({ stationId: 1 });
    expect(toggleMachine(draftOf(zone(1, { areas: [sub] })), none, A, null).over).toEqual([expect.objectContaining({ modelId: A, source: "ADD" })]);
    expect(driftOf({ ...z, areas: [sub] }, none)).toEqual({ added: [], missing: [] });
    const [e] = toEngineZones([z]);
    expect(e.boxes).toHaveLength(1);
    expect(e.subs).toEqual([{ name: "SUB 1", box: { x0: sub.x0, x1: sub.x1, z0: sub.z0, z1: sub.z1 }, shape: shapeOfBox(sub), key: "a1" }]);
    expect(e.keys).toEqual(["a0"]);
  });

  it("shaped area: only what is inside the shape, not the rectangle around it", () => {
    const b = around([A]);
    const p = PLACES.get(A)!;
    const far: Area = { ...b, x1: b.x1 + 40, z1: b.z1 + 40 }; // A sits in its x0 / z0 corner
    const cut = { ...far, shape: cornerTo(shapeOfBox(far), 0, { x: far.x1 - 1, z: far.z1 - 1 }) }; // corner pulled away from A
    expect(machinesIn([far])).toContain(A);
    expect(machinesIn([cut])).not.toContain(A);
    expect(toggleMachine(draftOf(zone(1, { areas: [cut] })), none, A, null).over).toEqual([expect.objectContaining({ modelId: A, source: "ADD" })]);
    expect(mergeMachines(draftOf(zone(1, { areas: [{ ...far, stationId: 1 }, { ...b, stationId: 2, shape: cut.shape }] })), none).rows.find((r) => r.modelId === A)).toMatchObject({ stationId: 1 });
    const zs = toEngineZones([zone(1, { areas: [cut] })]);
    expect(zoneUnder(p, zs)).toBeNull();
    expect(zoneUnder({ x: far.x1 - 0.5, z: far.z1 - 5 }, zs)).toMatchObject({ id: "db:1", key: "a0" });
  });

  it("zone under the pointer: the smallest box wins, a sub zone before its zone", () => {
    const b = (x1: number) => ({ x0: 0, x1, z0: 0, z1: x1 });
    const zs = [{ id: "big", name: "", color: "", boxes: [b(10)], machineIds: [], subs: [{ name: "s", box: b(2) }] }, { id: "in", name: "", color: "", boxes: [b(5)], machineIds: [] }];
    expect(zoneUnder({ x: 8, z: 8 }, zs)).toEqual({ id: "big", sub: -1 });
    expect(zoneUnder({ x: 4, z: 4 }, zs)).toEqual({ id: "in", sub: -1 });
    expect(zoneUnder({ x: 1, z: 1 }, zs)).toEqual({ id: "big", sub: 0 });
    expect(zoneUnder({ x: 20, z: 1 }, zs)).toBeNull();
    expect(zoneUnder({ x: 1, z: 1 }, zs, { zones: true, subs: false })).toEqual({ id: "in", sub: -1 });
    expect(zoneUnder({ x: 8, z: 8 }, zs, { zones: false, subs: true })).toBeNull();
    expect(zoneUnder({ x: 8, z: 8 }, [{ ...zs[0], always: true }], { zones: false, subs: false })).toEqual({ id: "big", sub: -1 }); // the zone being edited is never hidden
  });
});

const P = (x: number, z: number, modelId: string | null = null, label: string | null = null): FlowPoint => ({ x, z, modelId, label });

describe("flows", () => {
  it("square: floor taps slide onto the run, a named point gets one corner", () => {
    let f = flowStep([], P(0, 0), true);
    f = flowStep(f, P(10, 1), true);
    expect(f[1]).toMatchObject({ x: 10, z: 0 });
    f = flowStep(f, P(20, -8, null, "QC"), true); // was running along x: straight on, then turn
    expect(f.slice(2)).toEqual([P(20, 0), P(20, -8, null, "QC")]);
    expect(flowStep(f, P(25, -20), false).at(-1)).toMatchObject({ x: 25, z: -20 });
    expect(flowStep(f, P(20, -8, null, "QC"), true)).toBe(f); // same spot twice
  });

  it("solid ribbon covers the path, dashes leave gaps and keep their rhythm", () => {
    const path = [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 10 }];
    const s = flowParts(path, "SOLID", 0.5);
    expect(s.length).toBe(20);
    const sum = (l: { len: number }[]) => l.reduce((a, b) => a + b.len, 0);
    expect(sum(s.bars)).toBeCloseTo(20 - 0.9 + 0.5, 5); // minus the last head, plus the closed corner
    const d = flowParts(path, "DASH", 0.5);
    expect(sum(d.bars) / 20).toBeGreaterThan(0.5);
    expect(sum(d.bars) / 20).toBeLessThan(0.65);
    expect(d.bars.every((b) => b.f >= 0 && b.f <= 1)).toBe(true);
  });

  it("arrows point along the run and the last one ends at the end of the path", () => {
    const { arrows } = flowParts([{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 10 }], "SOLID", 0.5);
    expect(arrows[0].a).toBeCloseTo(0);
    const end = arrows.at(-1)!;
    expect(end.a).toBeCloseTo(-Math.PI / 2); // +z
    expect(end.z + end.len / 2).toBeCloseTo(10);
    expect(flowParts([{ x: 0, z: 0 }, { x: 0, z: 0 }], "DASH", 0.5)).toEqual({ bars: [], arrows: [], length: 0 });
  });

  it("a point of use takes its flow stops along when it is moved or renamed", () => {
    const d = { ...draftOf(zone(1)), points: [{ x: 5, z: 5, name: "QC", type: "QC" as const, stationId: null }], flows: [{ name: "F", style: "SOLID" as const, color: "#2563eb", points: [P(0, 5), P(5, 5, null, "QC"), P(5, 5, null, null)] }] };
    const e = editPoint(editPoint(d, 0, { x: 9 }), 0, { name: "QC-2" });
    expect(e.flows[0].points).toEqual([P(0, 5), P(9, 5, null, "QC-2"), P(5, 5)]);
  });

  it("path follows the machine of the model, not the saved spot, and stops at its edge", () => {
    const a = PLACES.get(A)!;
    const p = flowPath([P(0, 0, A), P(a.x + 20, a.z)]);
    expect(p[0].x).toBeCloseTo(a.x + a.hw + 0.4);
    expect(p[0].z).toBeCloseTo(a.z);
    expect(flowPath([P(1, 2, "GONE"), P(3, 2)])[0]).toEqual({ x: 1, z: 2 });
  });
});
