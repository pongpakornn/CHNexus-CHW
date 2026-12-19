// BACK PLATE ASSY (F10, beside SW-340-55 / SW-340-56): rollers -> 2 spot welders -> rack -> press BP-110 (TBD) -> rollers -> green steel carts, as ZONE M · drawn from นนท์'s photos (2026-12-19)
//   Plant axes (+X west, +Z north), operators stand on the north side of the machines. The way of the parts = entry "BP" of src/app/(app)/model-line/zoneOut.json (PLAY reads the same numbers).
import fs from "node:fs";
import { kit } from "./model-line-edits.mjs";
import { props } from "./model-line-props.mjs";
import { disc as plate, fan, table, tray } from "./model-line-zonekm.mjs";
import { rollers, steelBin } from "./model-line-zonem.mjs";

const [BLUE, YELLOW, SHEET, RED, GREY, DARK, GREEN] = ["#1d5bb5", "#ecd92f", "#f3f5f4", "#b3242a", "#c8c9c2", "#2b2f33", "#1f6350"];
/** everything round the line is placed for these: the line or the bin somewhere else = look at it again */
const PLAN = `[[237,0.84,-5.75],[237.85,0.8,-5.75]] [[239.55,0.78,-6.25],[240.75,0.75,-6.25]] [[242.2,0.9,-5.2],[242.2,0.86,-3.3]] 242.2 -2.45`;

/** what can be moved in LAYOUT (model-line-move.mjs), first box that fits wins · ids stay for ever, saved layouts use them */
export const MOVE = [
  { id: "FX-BP-FEED", name: "FEED ROLLERS", th: "รางลูกกลิ้งป้อนเข้าเครื่องเชื่อม", box: [236.6, 238.25, -6.15, -5.35] },
  { id: "FX-BP-RINGS", name: "RING CRATE", th: "ลังเขียวแหวน Dust Ring", box: [237.45, 238.25, -6.75, -6.17] },
  { id: "FX-BP-RACK", name: "ROLLER RACK", th: "รางลูกกลิ้งรอเข้าเครื่องปั๊ม", box: [239.15, 241.15, -6.65, -5.85], kind: "rack", decks: [0.32, 0.76] },
  { id: "FX-BP-ROLLER", name: "ROLLER LINE OUT", th: "รางลูกกลิ้งขาออกไปรถเข็น", box: [241.8, 242.6, -5.6, -3.0] },
  { id: "FX-BP-BIN", name: "STEEL CART PARTS", th: "รถเข็นเหล็กเขียวรับชิ้นงาน B", box: [241.5, 242.9, -2.95, -1.95], y: [0, 0.9] },
  ...[240.65, 239.15, 237.65].map((x, n) => ({ id: `FX-BP-BIN-E${n + 1}`, name: `STEEL CART ${n + 1}`, th: `รถเข็นเหล็กเขียว ${n + 1}`, box: [x - 0.73, x + 0.73, -2.95, -1.95], y: [0, 0.9] })),
  { id: "FX-BP-TABLE", name: "WORK TABLE", th: "โต๊ะงานตรวจชิ้นงาน + พัดลม", box: [239.8, 240.8, -4.5, -3.7] },
  { id: "FX-BP-KANBAN", name: "PROGRESSIVE POST BOARD", th: "บอร์ด PROGRESSIVE POST ASSY BACK PLATE", box: [242.9, 243.9, -6.2, -5.7] },
  { id: "FX-BP-NUGGET", name: "NUGGET TEST RACK", th: "ชั้น NUGGET TEST + ลังแดง", box: [242.9, 243.9, -5.4, -4.7] },
  { id: "FX-BP-POKAYOKE", name: "POKA-YOKE BOARD", th: "บอร์ด Poka-yoke บนขาตั้ง", box: [236.7, 237.5, -5.06, -4.54] },
  { id: "FX-BP-CABINET", name: "CONTROL CABINET", th: "ตู้ควบคุมไฟฟ้าสีเทา", box: [243.4, 244.4, -7.95, -7.25] },
  { id: "FX-BP-FAN", name: "STAND FAN", th: "พัดลมตั้งพื้น", box: [242.85, 243.55, -4.4, -3.75] },
  { id: "FX-BP-SIGN", name: "BACK PLATE ASSY SIGN", th: "ป้าย BACK PLATE ASSY", box: [236.6, 237.8, -4.0, -3.7] },
  { id: "FX-BP-MODEL-BOARD", name: "BACK PLATE LH / RH BOARD", th: "ป้าย BACK PLATE LH / RH 640A", box: [239.3, 240.2, -7.85, -7.55] },
];

export function backPlate(far) {
  const E = JSON.parse(fs.readFileSync(new URL("../src/app/(app)/model-line/zoneOut.json", import.meta.url), "utf8")).find((z) => z.zone === "BP");
  if (`${JSON.stringify([E.feed.from, E.feed.to])} ${JSON.stringify(E.rack)} ${JSON.stringify(E.way)} ${E.bin.x} ${E.bin.z}` !== PLAN) throw new Error("BACK PLATE: way or bin in zoneOut.json moved: check what stands round them in model-line-backplate.mjs");
  const k = kit();
  const P = props(k, far);
  const { pipe, joint, axes, card, solid, write } = P;
  const { run } = rollers(k, far);
  const front = (x, z) => axes(x, z, "+z");
  const tube = (c, x, z, y0, y1, r = 0.018) => k.box(c, x - r, x + r, y0, y1, z - r, z + r);
  /** blue board with a yellow title and sheets on two cream pipe legs, looks north */
  const board = (x, z, w, y0, y1, title, sheets = 4) => {
    const m = front(x, z);
    for (const u of [-w / 2, w / 2]) { pipe(m(u, 0, 0), m(u, y1, 0)); pipe(m(u, 0.02, -0.22), m(u, 0.02, 0.22)); joint(...m(u, y1, 0)); }
    solid(BLUE, m, -w / 2, w / 2, y0, y1, 0.02, 0.035);
    card(YELLOW, m, -w / 2 + 0.04, w / 2 - 0.04, y1 - 0.09, y1 - 0.03, 0.04);
    if (far) return m;
    write("#16181b", m, title, 0.03, 0, y1 - 0.08, 0.043, w - 0.12);
    for (let i = 0; i < sheets; i++) card(SHEET, m, -w / 2 + 0.06 + (i * (w - 0.12)) / sheets, -w / 2 + 0.04 + ((i + 1) * (w - 0.12)) / sheets, y0 + 0.06, y1 - 0.14, 0.04);
    return m;
  };

  // rollers: feed to SW-340-55, rack to the press, out of the press to the carts
  run(E.feed.from, E.feed.to, 0.33, { legs: [0.05, 0.95] });
  run(E.rack[0], E.rack[1], 0.33, { legs: [0.04, 0.96] });
  run(E.way[0], E.way[1], 0.33, { legs: [0.03, 0.5, 0.97] });

  // green crate with coils of dust rings beside the first welder
  const [rx, rz] = [237.85, -6.45];
  table(k, far, rx - 0.33, rx + 0.33, rz - 0.22, rz + 0.22, 0.52, [0.2]);
  tray(k, far, rx, 0.52, rz, 0.6, 0.38, 0.26, GREEN);
  if (!far) for (let j = 0; j < 6; j++) plate(k, far, P, rx - 0.22 + j * 0.09, 0.8, rz, "+x", { r: 0.17, deep: 0.01, n: 12 });

  // the carts: parts go into the first one, the others wait beside it (two full, one empty)
  steelBin(k, far, E.bin.x, E.bin.z);
  steelBin(k, far, 240.65, -2.45);
  steelBin(k, far, 239.15, -2.45, { discs: true });
  steelBin(k, far, 237.65, -2.45, { discs: true });

  // work table with back plates and a small fan
  table(k, far, 239.85, 240.75, -4.45, -3.95, 0.86, [0.3]);
  k.box(DARK, 239.86, 240.74, 0.86, 0.88, -4.44, -3.96);
  if (!far) for (const [x, y] of [[240.05, 0.885], [240.4, 0.885], [240.4, 0.915]]) plate(k, far, P, x, y, -4.2, "up", { r: 0.16 });
  fan(k, far, P, 240.6, 1.15, -4.0, "-z", 0.14, 0.2);

  // PROGRESSIVE POST ASSY BACK PLATE board, NUGGET TEST rack with the red NG crate, poka-yoke board at the feed
  board(243.4, -5.95, 0.8, 0.9, 1.75, "PROGRESSIVE POST ASSY BACK PLATE", 2);
  const n = front(243.4, -5.05);
  for (const u of [-0.42, 0.42]) for (const w of [-0.25, 0.25]) pipe(n(u, 0, w), n(u, 1.0, w));
  for (const y of [0.3, 1.0]) for (const w of [-0.25, 0.25]) pipe(n(-0.42, y, w), n(0.42, y, w));
  solid(YELLOW, n, -0.42, 0.42, 0.9, 0.96, 0.25, 0.27);
  if (!far) write("#16181b", n, "NUGGET TEST", 0.03, -0.2, 0.915, 0.275, 0.3);
  if (!far) for (let i = 0; i < 6; i++) card(["#f0dc3c", "#ea9ac4", "#4fa98a", "#ee9a52", "#3f9fcb", "#a295cf"][i], n, -0.38 + i * 0.13, -0.27 + i * 0.13, 0.5, 0.6, 0.27);
  tray(k, far, 243.4, 0.02, -5.05, 0.55, 0.35, 0.22, RED);
  board(237.1, -4.8, 0.55, 0.85, 1.6, "POKA-YOKE", 2);

  // grey control cabinet and a stand fan
  solid(GREY, front(243.9, -7.6), -0.45, 0.45, 0, 1.9, -0.3, 0.3, "FKLRT");
  if (!far) {
    const c = front(243.9, -7.6);
    for (const u of [-0.3, 0, 0.3]) card("#9ea39f", c, u - 0.12, u + 0.12, 0.3, 1.6, 0.305);
    for (let i = 0; i < 6; i++) card(i % 2 ? "#2c9c54" : RED, c, -0.35 + i * 0.05, -0.32 + i * 0.05, 1.7, 1.73, 0.31);
  }
  tube(DARK, 243.2, -4.05, 0, 1.3, 0.02);
  k.box(DARK, 242.95, 243.45, 0, 0.03, -4.3, -3.8);
  fan(k, far, P, 243.2, 1.45, -4.05, "+z", 0.2, 0.1);

  // name of the line on a pipe post at the walkway, LH / RH sign behind the rack
  const s = front(237.2, -3.85);
  pipe(s(0, 0, 0), s(0, 2.0, 0));
  pipe(s(-0.3, 0.02, 0), s(0.3, 0.02, 0));
  solid(BLUE, s, -0.5, 0.5, 2.0, 2.26, -0.012, 0.004);
  card(SHEET, s, -0.47, 0.47, 2.03, 2.23, 0.008);
  if (!far) write("#16181b", s, "BACK PLATE ASSY", 0.08, 0, 2.08, 0.011, 0.88);
  const b = front(239.75, -7.7);
  for (const u of [-0.35, 0.35]) tube("#79858a", 239.75 + u, -7.7, 0, 1.2, 0.015);
  solid(BLUE, b, -0.4, 0.4, 0.95, 1.25, -0.012, 0.004);
  card(SHEET, b, -0.37, 0.37, 0.98, 1.22, 0.008);
  if (!far) {
    write("#16181b", b, "BACK PLATE LH 640A", 0.035, 0, 1.13, 0.011, 0.7);
    write("#c9474a", b, "BACK PLATE RH 640A", 0.035, 0, 1.02, 0.011, 0.7);
  }
  return k.out("area_F10_back_plate", true);
}
