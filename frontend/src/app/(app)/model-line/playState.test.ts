import { describe, expect, it } from "vitest";
import { isPlaying, STOPPED, toggleAll, toggleLine } from "./playState";

const line = ["a", "b"];
describe("PLAY / PAUSE", () => {
  it("one machine plays and stops its whole line", () => {
    const p = toggleLine(STOPPED, "a", line);
    expect([isPlaying(p, "a"), isPlaying(p, "b"), isPlaying(p, "c")]).toEqual([true, true, false]);
    expect(toggleLine(p, "b", line)).toEqual(STOPPED);
  });
  it("while everything plays, one line can pause and go on", () => {
    const all = toggleAll(STOPPED);
    expect(isPlaying(all, "a")).toBe(true);
    const p = toggleLine(all, "a", line);
    expect([isPlaying(p, "a"), isPlaying(p, "b"), isPlaying(p, "c")]).toEqual([false, false, true]);
    expect(isPlaying(toggleLine(p, "b", line), "a")).toBe(true);
  });
  it("PLAY of the toolbar starts or stops all, whatever was set before", () => {
    const p = toggleAll(toggleLine(STOPPED, "a", line));
    expect([isPlaying(p, "a"), isPlaying(p, "c")]).toEqual([true, true]);
    expect(toggleAll(toggleLine(p, "a", line))).toEqual(STOPPED);
  });
});
