import { describe, expect, it } from "vitest";
import { changedKeys, mergeByKey } from "./liveRows";

const k = (r: { id: number }) => r.id;
describe("mergeByKey", () => {
  it("unchanged -> same reference", () => {
    const prev = [{ id: 1, n: "a" }, { id: 2, n: "b" }];
    expect(mergeByKey(prev, prev.map((r) => ({ ...r })), k)).toBe(prev);
  });
  it("one changed row -> only that object is new", () => {
    const prev = [{ id: 1, n: "a" }, { id: 2, n: "b" }];
    const out = mergeByKey(prev, [{ id: 1, n: "a" }, { id: 2, n: "X" }], k);
    expect(out).not.toBe(prev);
    expect(out[0]).toBe(prev[0]);
    expect(out[1]).not.toBe(prev[1]);
    expect(changedKeys(prev, out, k)).toEqual([2]);
  });
  it("added / removed rows, order follows next", () => {
    const prev = [{ id: 1 }, { id: 2 }];
    const out = mergeByKey(prev, [{ id: 3 }, { id: 1 }], k);
    expect(out.map(k)).toEqual([3, 1]);
    expect(out[1]).toBe(prev[0]);
  });
  it("reorder only -> new array, same objects", () => {
    const prev = [{ id: 1 }, { id: 2 }];
    const out = mergeByKey(prev, [{ id: 2 }, { id: 1 }], k);
    expect(out).not.toBe(prev);
    expect(out[0]).toBe(prev[1]);
  });
});
