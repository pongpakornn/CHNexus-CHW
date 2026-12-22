import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import equipment from "./equipment.json";
import props from "./props.json";

// guards the metadata contract of PLAN-model-line-flex2.md on the real tool / prop rows
type Row = { file?: string; id?: string; name: string; b: number[]; kind?: string; maxLevels?: number; decks?: number[]; tint?: unknown; label?: unknown; group?: string; x?: number; z?: number };
const tools = equipment as Row[];
const plant = props as Row[];
const all: [string, Row][] = [...tools.map((r) => [r.file ?? r.name, r] as [string, Row]), ...plant.map((r) => [r.id ?? r.name, r] as [string, Row])];
const PUB = path.resolve(__dirname, "../../../../public/model-line");
const bad = (f: (r: Row) => boolean) => all.filter(([, r]) => f(r)).map(([k]) => k);

describe("model-line metadata contract", () => {
  it("kind is an allowed value", () => {
    expect(bad((r) => r.kind !== undefined && !["box", "pallet", "bin", "rack", "fence", "nbt"].includes(r.kind))).toEqual([]);
  });
  it("maxLevels is an integer 1..8", () => {
    expect(bad((r) => r.maxLevels !== undefined && !(Number.isInteger(r.maxLevels) && r.maxLevels >= 1 && r.maxLevels <= 8))).toEqual([]);
  });
  it("decks ascend, > 0 and within the item height", () => {
    expect(bad((r) => !!r.decks && (!Array.isArray(r.decks) || r.decks.some((d, i) => !(d > 0) || d > r.b[4] - r.b[1] + 0.01 || (i > 0 && d <= r.decks![i - 1]))))).toEqual([]);
  });
  it("tint is true, label is box|number", () => {
    expect(bad((r) => r.tint !== undefined && r.tint !== true)).toEqual([]);
    expect(bad((r) => r.label !== undefined && !["box", "number"].includes(r.label as string))).toEqual([]);
  });
  it("props groups: >= 2 members, all within 15 m", () => {
    const g = new Map<string, Row[]>();
    for (const p of plant) if (p.group) g.set(p.group, [...(g.get(p.group) ?? []), p]);
    const small = [...g].filter(([, m]) => m.length < 2).map(([k]) => k);
    const wide = [...g].filter(([, m]) => m.some((a) => m.some((c) => Math.hypot(a.x! - c.x!, a.z! - c.z!) >= 15))).map(([k]) => k);
    expect(small).toEqual([]);
    expect(wide).toEqual([]);
  });
  it("every tool file exists and has a thumb", () => {
    const missing = tools.flatMap((t) => [fs.existsSync(path.join(PUB, t.file!)) ? "" : t.file!, fs.existsSync(path.join(PUB, "thumb", t.file!.replace(/\.glb$/, ".webp"))) ? "" : `thumb:${t.file}`]).filter(Boolean);
    expect(missing).toEqual([]);
  });
  const tool = (f: string) => tools.find((t) => t.file === f)!;
  it("black PALLET holds exactly 2x2 BOX footprints (within 2 cm)", () => {
    const p = tool("EQ_Pallet.glb").b, x = tool("EQ_Box.glb").b;
    expect(Math.abs(p[3] - p[0] - 2 * (x[3] - x[0]))).toBeLessThanOrEqual(0.02);
    expect(Math.abs(p[5] - p[2] - 2 * (x[5] - x[2]))).toBeLessThanOrEqual(0.02);
  });
  it("BOX maxLevels 5, BIN CHR PRODUCTION B maxLevels 4", () => {
    expect(tool("EQ_Box.glb").maxLevels).toBe(5);
    expect(tool("EQ_BinB.glb").maxLevels).toBe(4);
  });
});
