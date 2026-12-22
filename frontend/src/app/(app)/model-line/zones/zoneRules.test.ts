import { describe, expect, it } from "vitest";
import { PLACES, type ModelZone } from "../zoneModel";
import { groupEngineZone, groupsOf, pointsByType, searchableZones, stopsOf, zoneRefById } from "./zoneRules";

const id1 = [...PLACES.keys()][0];
const id2 = [...PLACES.keys()][1];
const zone = (zoneId: number, p: Partial<ModelZone> = {}): ModelZone => ({ zoneId, code: `Z${zoneId}`, name: null, color: null, department: null, active: true, revision: 1, updatedBy: null, updatedDate: null, stations: [], areas: [], machines: [], points: [], flows: [], ...p });
const st = (stationId: number) => ({ stationId, code: `G${stationId}`, name: null, active: true });
const mc = (modelId: string, stationId: number | null, source: "AREA" | "ADD" | "REMOVE" = "AREA") => ({ modelId, machineCode: null, stationId, source });
const box = { stationId: null, x0: 24.5, x1: 49.5, z0: -52.3, z1: 0.1 }; // in F2

describe("zone view helpers", () => {
  it("only the zones drawn on the master are found, no built-in names", () => {
    expect(searchableZones([zone(1), zone(2, { active: false, areas: [box] })])).toEqual([]);
    const zs = [zone(5, { code: "PRESS1", areas: [box] })];
    expect(searchableZones(zs).map((z) => z.id)).toEqual(["db:5"]);
    expect(zoneRefById(zs, "db:5")).toEqual({ id: "db:5", name: "PRESS1", factory: "F2" });
    expect(zoneRefById(zs, "PRESS-1")).toBeUndefined();
    const sub = [zone(5, { code: "PRESS1", areas: [box, { ...box, name: "" }, { ...box, name: "QC" }] })];
    expect(searchableZones(sub).map((z) => [z.id, z.name])).toEqual([["db:5", "PRESS1"], ["db:5/sub/1", "PRESS1 › QC"]]);
    expect(zoneRefById(sub, "db:5/sub/7")).toBeUndefined();
  });
  it("groups: machines / points by station, the rest together, REMOVE left out", () => {
    const z = zone(1, { stations: [st(1), st(2)], machines: [mc(id1, 1), mc(id2, null), mc("nope", 1), mc(id2, 2, "REMOVE")], points: [{ stationId: 2, name: "P", type: "IN", x: 0, z: 0 }] });
    const g = groupsOf(z);
    expect(g.map((r) => [r.station?.code ?? null, r.machines.length, r.points.length])).toEqual([["G1", 1, 0], ["G2", 0, 1], [null, 1, 0]]);
  });
  it("a picked group keeps the zone id and holds only its areas and machines", () => {
    const z = zone(7, { areas: [{ stationId: 1, x0: 0, x1: 1, z0: 0, z1: 1 }, { stationId: 2, x0: 2, x1: 3, z0: 2, z1: 3 }], machines: [mc(id1, 1), mc(id2, 2)] });
    const e = groupEngineZone(z, 1);
    expect(e).toMatchObject({ id: "db:7", boxes: [{ x0: 0, x1: 1, z0: 0, z1: 1 }], machineIds: [id1] });
  });
  it("points by type and ordered stops without corners", () => {
    expect(pointsByType([{ stationId: null, name: "a", type: "QC", x: 0, z: 0 }, { stationId: null, name: "b", type: "IN", x: 0, z: 0 }]).map(([t]) => t)).toEqual(["IN", "QC"]);
    expect(stopsOf([{ modelId: id1, label: null, x: 0, z: 0 }, { modelId: null, label: null, x: 1, z: 0 }, { modelId: null, label: "STORE", x: 2, z: 0 }]).length).toBe(2);
  });
});
