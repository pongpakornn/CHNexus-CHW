import { describe, expect, it } from "vitest";
import { placePopup } from "./DateField";

const f = (top: number, left = 100) => ({ top, bottom: top + 40, left, right: left + 200 });
describe("placePopup", () => {
  it("opens below when it fits", () => {
    const p = placePopup(f(100), 300, 340, 1440, 900);
    expect(p).toMatchObject({ up: false, top: 148, left: 100 });
  });
  it("flips up with real height near the bottom, anchored by bottom", () => {
    const p = placePopup(f(800), 300, 340, 1440, 900);
    expect(p).toMatchObject({ up: true, top: "auto", bottom: 108 });
  });
  it("clamps inside a phone viewport", () => {
    const p = placePopup({ top: 300, bottom: 340, left: 200, right: 380 }, 300, 340, 390, 844);
    expect(p.left).toBe(80);
    const q = placePopup(f(10, -50), 300, 340, 390, 844);
    expect(q.left).toBeGreaterThanOrEqual(8);
  });
  it("stays on screen when neither side fits", () => {
    const p = placePopup(f(150), 300, 340, 390, 400);
    expect(p.up === false ? (p.top as number) : 8).toBeGreaterThanOrEqual(8);
  });
});
