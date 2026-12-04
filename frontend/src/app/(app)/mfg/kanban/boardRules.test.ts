import { describe, expect, it } from "vitest";
import { barPct, trackIds } from "./boardRules";

describe("barPct", () => {
  it("finished step / card = full bar", () => {
    expect(barPct("DONE", 3, 0, 10)).toBe(100);
    expect(barPct("WAITING", 4, 0, 10)).toBe(100);
    expect(barPct("HOLD", 2, 0, 10)).toBe(100); // full box waiting for สั่งผลิต
  });
  it("new card not dispatched yet = empty, running = pcs of the step", () => {
    expect(barPct("HOLD", 1, 0, 10)).toBe(0);
    expect(barPct("RUN", 2, 4, 10)).toBe(40);
    expect(barPct("WAIT", 2, 0, 0)).toBe(0);
  });
});

describe("trackIds", () => {
  const cards = [
    { cardId: 1, kanbanCode: "K-10", name: "TANK", partA: "A902" },
    { cardId: 2, kanbanCode: "K-100", name: "CORE", partA: null },
    { cardId: 3, kanbanCode: "K-10", name: "TANK", partA: "A902" },
  ];
  it("picked code = exact cards only", () => expect([...trackIds(cards, "k-10")]).toEqual([1, 3]));
  it("typed text = contains code / part / name", () => {
    expect([...trackIds(cards, "K-1")]).toEqual([1, 2, 3]);
    expect([...trackIds(cards, "core")]).toEqual([2]);
  });
  it("blank = nothing", () => expect(trackIds(cards, " ").size).toBe(0));
});
