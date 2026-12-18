import { describe, expect, it } from "vitest";
import type { Machine } from "@/lib/oee";
import { MANUAL, isAuto, liveItems, modelIdOf, modelIdsOf } from "./oeeMap";

const id = (name: string) => modelIdOf({ key: name, name });

describe("OEE machine -> 3D model", () => {
  it("maps Prg / Transfer presses that are in the model, size padded to 3", () => {
    expect(id("Press 1 Prg 200-19")).toBe("PM-200-19");
    expect(id("Press 1 Prg 200-31")).toBe("PM-200-31");
    expect(id("Press 1 Prg 300-02")).toBe("PM-300-02");
    expect(id("Press 1 Prg 300-04")).toBe("PM-300-04");
    expect(id("Press 1 Prg 300-07")).toBe("PM-300-07");
    expect(id("Press 1 Prg 400-02")).toBe("PM-400-02");
    expect(id("Press 1 Transfer 250-02")).toBe("PM-250-02");
    expect(id("Press 2 Prg 150-12")).toBe("PM-150-12");
    expect(id("Press 2 Prg 200-09")).toBe("PM-200-09");
    expect(id("Press 2 Prg 80-08")).toBe("PM-080-08");
  });

  it("never guesses the others", () => {
    expect(id("Press 2 Prg 200-99")).toBeNull(); // not in the 3D model
    expect(id("Press 1 200-19")).toBeNull(); // no Prg / Transfer
    expect(id("Press 1 Prg 200-19 / 200-31")).toBeNull(); // two codes
  });

  it("MANUAL (confirmed 2026-12-18): 7 names -> one model machine, 4 unused stay unmapped", () => {
    const want: Record<string, string> = { "Press 2 Zone C": "PM-080-02", "Press 2 Zone B": "PM-200-14", "Press 2 Zone M": "PM-110-09", "Press 2 Zone A": "PM-110-10", "Press 2 Robot Bracket Tilt": "PM-080-10", "Pipe Rb 053y": "RB-340-37", "Pipe Rb 112y": "RB-340-38" };
    for (const [n, v] of Object.entries(want)) expect(modelIdsOf({ key: "x|1", name: n })).toEqual([v]);
    expect(modelIdsOf({ key: "x|1", name: "  press 2 zone c " })).toEqual(["PM-080-02"]);
    for (const n of ["Press 1 NBT(Robot)", "Press 1 Assy NBT", "Press 2 Zone CP-TEK", "Press 2 Zone Ring Common"]) expect(modelIdsOf({ key: "x|1", name: n })).toEqual([]);
  });

  it("MANUAL: one OEE record -> several model machines, only the last shows the +PCS, unknown ids dropped", () => {
    MANUAL.zc = ["PM-200-19", "PM-200-31", "PM-999-99"];
    try {
      const m = { key: "zc", name: "Press 2 Zone C", state: "RUN", shift: { oee: 0.5 }, job: { order: "W1", ct: 3, cavity: 2, target: null, actual: 10 } } as unknown as Machine;
      expect(modelIdsOf(m)).toEqual(["PM-200-19", "PM-200-31"]);
      expect(modelIdOf(m)).toBe("PM-200-19");
      const it = liveItems([m]);
      expect(it.map((x) => [x.id, x.quiet, x.ct, x.cav, x.count])).toEqual([["PM-200-19", true, 3, 2, 10], ["PM-200-31", false, 3, 2, 10]]);
    } finally {
      delete MANUAL.zc;
    }
  });

  it("PRODUCTION AUTO = Prg / Transfer", () => {
    expect(isAuto("Press 2 Prg 200-09")).toBe(true);
    expect(isAuto("Press 1 Transfer 250-02")).toBe(true);
    expect(isAuto("Press 2 Zone B")).toBe(false);
  });

  it("live item: offline wins, reason colour, no OEE = '-'", () => {
    const m = (p: object) => ({ key: "1", name: "Press 1 Prg 200-19", state: "STOP", shift: { oee: null }, ...p }) as unknown as Machine;
    expect(liveItems([m({ reason: { code: 2, name: "SET UP" } })])[0]).toMatchObject({ id: "PM-200-19", state: "STOP", color: "#ffff00", text: "-" });
    expect(liveItems([m({ state: "RUN", offline: true, shift: { oee: 0.875 } })])[0]).toMatchObject({ state: "OFF", text: "87.5%" });
    expect(liveItems([m({ name: "Press 2 Zone CP-TEK" })])).toEqual([]);
  });

  it("count: real actual, else the pieces we counted, else unknown (never 0)", () => {
    const m = (p: object) => ({ key: "1", name: "Press 1 Prg 200-19", state: "RUN", shift: { oee: null }, ...p }) as unknown as Machine;
    const job = { order: "W1", ct: 6, target: 3400, actual: null, counted: 12 };
    expect(liveItems([m({ job })])[0]).toMatchObject({ job: "W1", ct: 6, cav: 1, count: 12, target: 3400, fis: false });
    expect(liveItems([m({ job: { ...job, actual: 2813 }, fis: { cavity: 4 } })])[0]).toMatchObject({ count: 2813, cav: 4, fis: true });
    expect(liveItems([m({ job: null })])[0]).toMatchObject({ job: "", count: null, target: null });
  });
});

describe("unused OEE records", () => {
  it("are flagged, case-insensitive; mapped ones are not", async () => {
    const { isUnused } = await import("./oeeMap");
    expect(isUnused(" Press 2 Zone CP-TEK ")).toBe(true);
    expect(isUnused("press 1 assy nbt")).toBe(true);
    expect(isUnused("Press 2 Zone C")).toBe(false);
  });
});
