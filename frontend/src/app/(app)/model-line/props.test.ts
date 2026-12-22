import fs from "node:fs";
import { BufferAttribute, BufferGeometry } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MACHINES } from "./catalog";
import { applyLayout, BASE_ID, copyOf, editItem, itemOf, layoutDiff, layoutMachines, layoutProps, machineList, MACHINE_TOOLS, moveItem, PROP_ID, PROPS, removeItem, resetItem } from "./plantLayout";
import { groupByProp } from "./propGeo";
import { machinesIn, PLACES } from "./zoneModel";

// things of the plant model that are moved like machines: their rows here, the real ones are checked against the shell below
vi.mock("./props.json", () => ({
  default: [
    { id: "FX-T-RACK", name: "RACK", th: "ชั้นวาง", x: 60, z: -30, rotY: 0, b: [-1, 0, -0.5, 1, 2, 0.5], tris: 10 },
    { id: "FX-T-BIN", name: "BIN", th: "ถัง", x: 62, z: -30, rotY: 0, b: [-0.5, 0, -0.5, 0.5, 1, 0.5], tris: 10 },
  ],
}));

describe("props in the layout", () => {
  afterEach(() => applyLayout([]));
  const at = (id: string) => PROPS.find((p) => p.id === id);

  it("are no machines: in no list, count, place or zone", () => {
    const n = layoutMachines([]).length;
    const moved = moveItem([], "FX-T-RACK", { x: 64 });
    applyLayout(moved);
    expect(layoutMachines(moved)).toHaveLength(n);
    for (const list of [MACHINES, MACHINE_TOOLS, machineList()]) expect(list.some((m) => PROP_ID.has(m.id))).toBe(false);
    expect(PLACES.has("FX-T-RACK")).toBe(false);
    expect(machinesIn([{ x0: -200, x1: 500, z0: -200, z1: 500 }])).not.toContain("FX-T-RACK");
  });
  it("without a saved row they stand as drawn", () => {
    expect(layoutProps([])).toEqual([...PROP_ID.values()]);
    expect(layoutProps([])[0]).toBe(BASE_ID.get("FX-T-RACK"));
  });
  it("move and turn, saved as a row without a file", () => {
    const items = moveItem(moveItem([], "FX-T-RACK", { x: 64.5, z: -20 }), "FX-T-RACK", { rotY: 90 });
    expect(layoutDiff([], items).items).toEqual([{ modelId: "FX-T-RACK", fileName: null, name: null, x: 64.5, y: 0, z: -20, rotY: 90, hidden: false, revision: 0 }]);
    applyLayout(items);
    expect(at("FX-T-RACK")).toMatchObject({ x: 64.5, z: -20, rotY: Math.PI / 2 });
    expect(at("FX-T-BIN")).toMatchObject({ x: 62, z: -30 });
  });
  it("hide, come back, cannot be copied", () => {
    const gone = removeItem([], "FX-T-BIN");
    applyLayout(gone);
    expect(at("FX-T-BIN")).toBeUndefined();
    expect(resetItem(gone, "FX-T-BIN")).toEqual([]);
    expect(itemOf(editItem(gone, "FX-T-BIN", { hidden: false }), "FX-T-BIN")?.hidden).toBe(false);
    expect(copyOf([], "FX-T-BIN", undefined)).toEqual([]);
  });
});

it("groupByProp: vertices of a prop side by side, every triangle keeps its corners", () => {
  const g = new BufferGeometry();
  const own = [2, 0, 1, 2, 1, 0, 2, 1, 0];
  g.setAttribute("position", new BufferAttribute(Float32Array.from(own.flatMap((n, i) => [i, n, 0])), 3));
  g.setIndex([0, 3, 6, 2, 4, 7, 1, 5, 8]);
  const at = groupByProp(g, own, ["A", "B"]);
  expect([...at]).toEqual([["A", [3, 3]], ["B", [6, 3]]]);
  const p = g.getAttribute("position");
  expect([...g.index!.array].map((v) => p.getX(v))).toEqual([0, 3, 6, 2, 4, 7, 1, 5, 8]);
  for (const [n, [from, count]] of [[1, at.get("A")!], [2, at.get("B")!]] as const) for (let v = from; v < from + count; v++) expect(p.getY(v)).toBe(n);
});

describe("props.json and the shell come from the same bake", () => {
  const read = (f: string) => fs.readFileSync(new URL(f, import.meta.url));
  const rows = JSON.parse(read("./props.json").toString()) as { id: string; name: string; th: string; x: number; z: number; b: number[] }[];
  const inShell = (f: string) => {
    const b = read(`../../../../public/model-line/shell/${f}.glb`);
    const { nodes } = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as { nodes: { extras?: { props?: string[] } }[] };
    return new Set(nodes.flatMap((n) => n.extras?.props ?? []));
  };
  it("same ids", () => {
    const ids = rows.map((r) => r.id);
    expect([...inShell("extras")].sort()).toEqual([...ids].sort());
    for (const id of inShell("extras-far")) expect(ids).toContain(id);
  });
  it("ids are unique and none of a machine", () => {
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
    expect(rows.filter((r) => MACHINES.some((m) => m.id === r.id) || !r.th || r.id.length > 40 || r.b.some((v) => !Number.isFinite(v)))).toEqual([]);
  });
});

it("splitProps: a part belongs to the first box it is completely in, floor paint and the rest stay with the plant", async () => {
  const { splitProps } = await import(/* @vite-ignore */ new URL("../../../../scripts/model-line-move.mjs", import.meta.url).href);
  const tri = (x: number, y0: number, y1: number) => [x, y0, 0, x + 0.5, y0, 0.5, x, y1, 0.5];
  const raw = [{ g: "area_T", mat: { name: "NEW_#ffffff", color: [1, 1, 1, 1] }, pos: Float32Array.from([...tri(0, 0, 1), ...tri(0, 0.01, 0.01), ...tri(5, 0, 1), ...tri(0, 1.2, 2)]), I: Uint32Array.from({ length: 12 }, (_, k) => k) }];
  const list = [
    { id: "FX-T-TOP", name: "TOP", th: "บน", box: [-1, 1, -1, 1], y: [1.1, 3] },
    { id: "FX-T-LOW", name: "LOW", th: "ล่าง", box: [-1, 1, -1, 1] },
  ];
  const { props } = splitProps(raw, () => list);
  expect([...props.values()].map((p) => [p.e.id, p.tris, p.lo[1], p.hi[1]])).toEqual([["FX-T-LOW", 1, 0, 1], ["FX-T-TOP", 1, expect.closeTo(1.2), 2]]);
  const tris = (of?: string) => raw.filter((r) => (r as { prop?: string }).prop === of).reduce((n, r) => n + r.I.length / 3, 0);
  expect([tris("FX-T-TOP"), tris("FX-T-LOW"), tris()]).toEqual([1, 1, 2]);
});
