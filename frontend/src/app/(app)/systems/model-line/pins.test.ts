import { describe, expect, it } from "vitest";
import { allSystems, choicesIn, matches, pinViews, placeOf, systemInfo, type SystemPin } from "./pins";

const pin = (id: number, systemKey: string): SystemPin => ({ id, systemKey, x: -38, y: 9, z: -74 });

describe("system pins", () => {
  it("a page or a stock inside a system", () => {
    const stocks = [{ stkId: 12, code: "STORE-FG", name: "Finish Goods" }];
    expect(systemInfo("cims/store", { store: true })).toMatchObject({ state: "open", href: "/cims/store", sub: "CIMS" });
    expect(systemInfo("cims/store/12", { store: true }, stocks)).toMatchObject({ state: "open", name: "STORE-FG", href: "/cims/store?stk=12" });
    expect(systemInfo("cims/store/12", { store: true }).state).toBe("denied"); // not loaded yet
    expect(systemInfo("cims/store/99", { store: true }, stocks).state).toBe("denied");
    expect(systemInfo("cims/store/12", {}, stocks).state).toBe("denied");
    expect(systemInfo("cims/nope", { store: true }).state).toBe("unknown");
    expect(choicesIn("cims", {}, null).map((s) => s.key)).toContain("cims/store");
    expect(choicesIn("cims/store", { store: true }, stocks).map((s) => s.key)).toEqual(["cims/store/12"]);
    expect(choicesIn("dms", {}, null)).toEqual([]);
  });
  it("every page of every system has its own key the API takes", () => {
    for (const s of allSystems({})) {
      const keys = choicesIn(s.key, {}, null).map((c) => c.key);
      expect(new Set(keys).size).toBe(keys.length);
      for (const k of keys) {
        expect(k).toMatch(/^(?=.{1,40}$)[a-z0-9-]+(\/[a-z0-9-]+){1,3}$/);
        expect(systemInfo(k, {}).state).not.toBe("unknown");
      }
    }
  });
  it("opens the first page the user may see", () => {
    expect(systemInfo("oee", { oee: true })).toMatchObject({ state: "open", href: "/oee/dashboard" });
    expect(systemInfo("chem", { chemSetup: true }).href).toBe("/chem/setup");
    expect(systemInfo("oee", {})).toMatchObject({ state: "denied", href: undefined });
  });
  it("ON PLAN: only a message, or open with a badge", () => {
    expect(systemInfo("dms", {})).toMatchObject({ state: "soon", plan: true });
    expect(systemInfo("model-line", {})).toMatchObject({ state: "open", plan: true, href: "/model-line" });
  });
  it("hides no-right and unknown pins, edit mode shows them all", () => {
    const pins = [pin(1, "oee"), pin(2, "edp"), pin(3, "gone-system"), pin(4, "dms")];
    expect(pinViews(pins, { oee: true }, false).map((p) => p.id)).toEqual([1, 4]);
    const all = pinViews(pins, { oee: true }, true);
    expect(all.map((p) => p.sys.state)).toEqual(["open", "denied", "unknown", "soon"]);
    expect(all[2].sys.name).toBe("GONE-SYSTEM");
  });
  it("offers every system once, ON PLAN ones too", () => {
    const keys = allSystems({}).map((s) => s.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual(expect.arrayContaining(["master", "newmodel", "dms"]));
  });
  it("names the place of a spot", () => {
    expect(placeOf(60, 1)).toBe("FACTORY 3");
    expect(placeOf(300, 60)).toBe("SITE");
  });
  it("search = every word", () => {
    expect(matches("data MASTER", "Master Data Management")).toBe(true);
    expect(matches("data oee", "Master Data Management")).toBe(false);
  });
});
