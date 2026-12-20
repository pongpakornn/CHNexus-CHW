import { describe, expect, it } from "vitest";
import { routeFrame, routeStops } from "./routeStops";
import type { ModelZone } from "./zoneModel";

const zone = (zoneId: number, code: string, more: Partial<ModelZone> = {}): ModelZone => ({
  zoneId, code, name: null, color: "#123456", department: null, active: true, revision: 1, updatedBy: null, updatedDate: null,
  stations: [], areas: [], machines: [], points: [], flows: [], ...more,
});
const box = (x0: number, z0: number, name?: string) => ({ x0, x1: x0 + 10, z0, z1: z0 + 10, stationId: null, name });
const pt = (name: string, x: number, z: number) => ({ name, x, z, stationId: null, type: "STORE" as const });

const press = zone(1, "PRESS", { areas: [box(0, 0), box(20, 0, "PR-A")], points: [pt("OUT", 5, 5)], machines: [{ modelId: "M1", machineCode: "M1", stationId: null, source: "AREA" }] });
const wip = zone(2, "STORE-WIP", { areas: [box(100, 0)], points: [pt("STORE-WIP", 101, 1)] });
const fg = zone(3, "STORE-FG", { points: [pt("STORE-FG", 200, 0)] });
const other = zone(4, "ASSY", { points: [pt("STORE-FG", 300, 0)] });
const places = new Map([["M1", { x: 7, z: 8 }]]);
const zones = [press, wip, fg, other];

describe("routeStops", () => {
  it("resolves in order: map point > sub zone > point name > machine > zone", () => {
    const r = routeStops(
      [
        { zone: "PRESS", sub: "PR-A", mapPoint: "PRESS/OUT" },
        { zone: "press", sub: "pr-a" },
        { zone: "STORE-WIP" },
        { zone: "XX", machine: "M1" },
        { zone: "PRESS" },
      ],
      zones,
      places,
    );
    expect(r.stops.map((s) => [s.n, s.via, s.x, s.z])).toEqual([
      [1, "MAP", 5, 5],
      [2, "SUB", 25, 5],
      [3, "POINT", 101, 1],
      [4, "MACHINE", 7, 8],
      [5, "ZONE", 5, 5],
    ]);
    expect(r.stops[3].zoneId).toBe(1); // machine without a known zone: the zone that owns it
    expect(r.missing).toEqual([]);
  });

  it("returns every matching point so a picker can be offered, and lists steps without a place", () => {
    const r = routeStops([{ zone: "STORE-FG", label: "STORE-FG" }, { zone: "FINAL", point: "F01" }], zones, places);
    expect(r.stops).toHaveLength(1);
    expect(r.stops[0].candidates.map((c) => c.key)).toEqual(["STORE-FG/STORE-FG", "ASSY/STORE-FG"]);
    expect(r.missing).toEqual([{ n: 2, label: "FINAL", sub: undefined }]);
  });

  it("a chosen map point that no longer exists falls back by name", () => {
    const r = routeStops([{ zone: "STORE-FG", mapPoint: "GONE/X" }], zones, places);
    expect(r.stops[0]).toMatchObject({ via: "POINT", x: 200 });
  });
});

describe("routeFrame", () => {
  it("frames only the used zones and only their used sub zones", () => {
    const { stops } = routeStops([{ zone: "PRESS", sub: "PR-A" }, { zone: "STORE-WIP" }], zones, places);
    const f = routeFrame(stops, zones);
    expect(f.map((z) => [z.id, z.always, z.subs?.map((s) => s.name)])).toEqual([
      ["db:1", true, ["PR-A"]],
      ["db:2", true, []],
    ]);
  });
});
