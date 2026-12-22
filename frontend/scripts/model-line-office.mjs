// Office tools of the MODEL LINE toolbox (นนท์'s photos 149 + 150, 2026-12-19): the old desk set split into separate tools - steel desk with a
//   drawer pedestal on the left, swivel chair, PC tower, 24" monitor, 55" TV on a floor pole stand and the same TV on a wall bracket.
//   Each xxxParts() returns the parts format of model-line-equip.mjs ({ colour: [box [x0, y0, z0, x1, y1, z1] | face [[x, y, z] x 3-4]] }),
//   metres, Y up, origin = floor centre, front = +Z. Colours are names of C (model-line-equip.mjs), so kit().put(parts, x, z) of
//   model-line-edits.mjs can draw them in the plant too.
//   Facing: desk = the user sits on +Z (drawers and knee space open to +Z, pedestal on the user's left = -X); chair = seat front to +Z
//   (turn it 180 degrees to sit at a desk); PC / monitor / TVs = screen or front panel to +Z.
//   tvWallParts(): back of the wall plate flush at the local z minimum, bottom of the TV at y = 0 (the editor's height lift puts it on a wall).

/** parts collector + boxes, faces, turned boxes and 8-sided cylinders */
function pk() {
  const parts = {};
  const box = (c, x0, y0, z0, x1, y1, z1) => (parts[c] ??= []).push([x0, y0, z0, x1, y1, z1]);
  const face = (c, pts) => (parts[c] ??= []).push(pts);
  /** box around centre o with half-axes L (along) and U (up-ish); the third half-axis is L x U scaled to s */
  const obox = (c, o, L, U, s) => {
    const n = [L[1] * U[2] - L[2] * U[1], L[2] * U[0] - L[0] * U[2], L[0] * U[1] - L[1] * U[0]];
    const S = n.map((v) => (v / Math.hypot(...n)) * s);
    const v = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
      const [a, b, d] = [i === 1 || i === 2 || i === 5 || i === 6 ? 1 : -1, i === 2 || i === 3 || i === 6 || i === 7 ? 1 : -1, i > 3 ? 1 : -1];
      return o.map((q, k) => q + a * L[k] + b * U[k] + d * S[k]);
    });
    for (const f of [[1, 2, 6, 5], [0, 4, 7, 3], [3, 7, 6, 2], [0, 1, 5, 4], [4, 5, 6, 7], [0, 3, 2, 1]]) face(c, f.map((i) => v[i]));
  };
  /** upright 8-sided cylinder, top cap only (or bottom too) */
  const cyl = (c, x, z, r, y0, y1, bottom = false) => {
    const p = (i, y) => [x + r * Math.cos((i * Math.PI) / 4), y, z + r * Math.sin((i * Math.PI) / 4)];
    for (let i = 0; i < 8; i++) face(c, [p(i, y0), p(i, y1), p(i + 1, y1), p(i + 1, y0)]);
    face(c, [7, 6, 5, 4, 3, 2, 1, 0].map((i) => p(i, y1)));
    if (bottom) face(c, [0, 1, 2, 3, 4, 5, 6, 7].map((i) => p(i, y0)));
  };
  /** lying 8-sided cylinder along x (castor wheel) */
  const wheel = (c, x0, x1, y, z, r) => {
    const p = (i, x) => [x, y + r * Math.sin((i * Math.PI) / 4), z + r * Math.cos((i * Math.PI) / 4)];
    for (let i = 0; i < 8; i++) face(c, [p(i, x0), p(i, x1), p(i + 1, x1), p(i + 1, x0)]);
    face(c, [7, 6, 5, 4, 3, 2, 1, 0].map((i) => p(i, x1)));
    face(c, [0, 1, 2, 3, 4, 5, 6, 7].map((i) => p(i, x0)));
  };
  return { parts, box, face, obox, cyl, wheel };
}

/** steel office desk 1.5 x 0.75 x 0.75: light top, grey frame, 3-drawer pedestal on the left (-X), modesty panel at the back */
export function deskParts() {
  const k = pk();
  const [W, D, H] = [0.75, 0.375, 0.75];
  k.box("wall", -W, H - 0.028, -D, W, H, D); // laminate top
  k.box("deck", -W + 0.005, H - 0.034, -D + 0.005, W - 0.005, H - 0.028, D - 0.005); // edge band under it
  // pedestal: body + drawers (0.15 / 0.2 / 0.29 high), gaps show the body, black handles, kick plate
  const [p0, p1, pz0, pz1] = [-W + 0.02, -W + 0.43, -D + 0.04, D - 0.03];
  k.box("deck", p0, 0.03, pz0, p1, H - 0.034, pz1);
  k.box("black", p0 + 0.01, 0, pz0 + 0.02, p1 - 0.01, 0.03, pz1 - 0.03);
  let y = H - 0.04;
  for (const h of [0.15, 0.2, 0.29]) {
    k.box("rail", p0 + 0.006, y - h + 0.005, pz1, p1 - 0.006, y - 0.005, pz1 + 0.018);
    k.box("black", (p0 + p1) / 2 - 0.07, y - 0.035, pz1 + 0.018, (p0 + p1) / 2 + 0.07, y - 0.02, pz1 + 0.034);
    y -= h;
  }
  // right end: two square legs, feet, side rail low and under the top
  for (const z of [-D + 0.04, D - 0.07]) {
    k.box("deck", W - 0.07, 0.015, z, W - 0.03, H - 0.034, z + 0.04);
    k.box("black", W - 0.075, 0, z - 0.005, W - 0.025, 0.015, z + 0.045);
  }
  k.box("deck", W - 0.065, 0.08, -D + 0.08, W - 0.035, 0.11, D - 0.07);
  k.box("deck", W - 0.065, H - 0.09, -D + 0.08, W - 0.035, H - 0.034, D - 0.07);
  // apron rail under the front edge and the modesty panel at the back
  k.box("deck", p1, H - 0.08, D - 0.06, W - 0.07, H - 0.034, D - 0.04);
  k.box("deck", p1, 0.3, -D + 0.05, W - 0.07, H - 0.034, -D + 0.065);
  return k.parts;
}

/** office swivel chair, seat front to +Z: 5-star base on castors, gas lift, seat, tilted back, two arms */
export function chairParts() {
  const k = pk();
  k.cyl("rim", 0, 0, 0.045, 0.085, 0.14);
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * Math.PI) / 5 + Math.PI / 2;
    const [cx, cz] = [Math.cos(a), Math.sin(a)];
    const [r0, r1] = [0.03, 0.3];
    // leg from the hub down to the castor
    k.obox("rim", [(cx * (r0 + r1)) / 2, 0.105, (cz * (r0 + r1)) / 2], [(cx * (r1 - r0)) / 2, -0.015, (cz * (r1 - r0)) / 2], [0, 0.016, 0], 0.02);
    k.cyl("rim", cx * r1, cz * r1, 0.012, 0.06, 0.095);
    k.box("black", cx * r1 - 0.012, 0.045, cz * r1 - 0.03, cx * r1 + 0.012, 0.075, cz * r1 + 0.02); // castor hood
    k.wheel("black", cx * r1 - 0.022, cx * r1 + 0.022, 0.026, cz * r1 - 0.006, 0.026);
  }
  k.cyl("black", 0, 0, 0.034, 0.14, 0.28); // shroud
  k.cyl("mesh", 0, 0, 0.022, 0.28, 0.4); // gas lift
  k.box("rim", -0.1, 0.4, -0.12, 0.1, 0.44, 0.1); // tilt mechanism
  // seat: cushion with a rounded-look front edge
  k.box("black", -0.24, 0.44, -0.22, 0.24, 0.5, 0.2);
  k.box("black", -0.23, 0.5, -0.21, 0.23, 0.515, 0.17);
  k.obox("black", [0, 0.48, 0.215], [0.235, 0, 0], [0, 0.03, -0.012], 0.015);
  // back: spine from under the seat up the rear, padded back tilted 10 degrees
  const t = (10 * Math.PI) / 180;
  k.obox("rim", [0, 0.5, -0.245], [0, 0.07, -0.012], [-0.03, 0, 0], 0.012);
  k.obox("black", [0, 0.83, -0.29], [0.23, 0, 0], [0, 0.26 * Math.cos(t), -0.26 * Math.sin(t)], 0.035);
  k.obox("rim", [0, 0.83, -0.33], [0.2, 0, 0], [0, 0.22 * Math.cos(t), -0.22 * Math.sin(t)], 0.008); // shell behind the pad
  // arms: post + pad
  for (const s of [-1, 1]) {
    k.box("rim", s * 0.265 - 0.015, 0.44, -0.08, s * 0.265 + 0.015, 0.66, -0.04);
    k.box("rim", s * 0.255 - 0.012, 0.44, -0.08, s * 0.275 + 0.012, 0.46, 0.02);
    k.box("black", s * 0.265 - 0.035, 0.66, -0.17, s * 0.265 + 0.035, 0.69, 0.08);
  }
  return k.parts;
}

/** PC tower 0.2 x 0.45 x 0.45, front panel to +Z */
export function pcParts() {
  const k = pk();
  k.box("black", -0.1, 0.02, -0.225, 0.1, 0.47, 0.215);
  k.box("rim", -0.095, 0.025, 0.215, 0.095, 0.465, 0.225); // front bezel
  for (let y = 0.06; y < 0.3; y += 0.03) k.box("joint", -0.07, y, 0.225, 0.07, y + 0.012, 0.227); // vent slots
  k.box("joint", -0.08, 0.38, 0.225, 0.08, 0.42, 0.229); // drive bay
  k.box("wall", -0.012, 0.435, 0.225, 0.012, 0.455, 0.23); // power button
  k.box("blue", 0.03, 0.441, 0.225, 0.06, 0.447, 0.229); // power LED
  for (const x of [-0.08, 0.06]) for (const z of [-0.2, 0.17]) k.box("joint", x, 0, z, x + 0.02, 0.02, z + 0.03); // feet
  return k.parts;
}

/** 24" monitor (0.53 x 0.32 panel) on its stand, screen to +Z */
export function monitorParts() {
  const k = pk();
  k.obox("black", [0, 0.008, -0.01], [0.13, 0, 0], [0, 0.008, 0], 0.095);
  k.box("rim", -0.025, 0.016, -0.075, 0.025, 0.26, -0.05); // neck
  k.box("black", -0.08, 0.18, -0.06, 0.08, 0.3, -0.02); // back bulge
  k.box("black", -0.265, 0.1, -0.02, 0.265, 0.42, 0); // panel
  k.box("blue", -0.255, 0.115, 0, 0.255, 0.41, 0.002); // screen: desktop, one window, taskbar
  k.box("wall", -0.17, 0.17, 0.002, 0.12, 0.37, 0.003);
  k.box("black", -0.255, 0.115, 0.002, 0.255, 0.13, 0.003);
  k.box("joint", -0.265, 0.1, 0, 0.265, 0.115, 0.004); // chin
  return k.parts;
}

/** 55" TV (1.23 x 0.71 panel), screen to +Z, bottom edge at y, back face of the panel at z = zb */
function tv(k, y, zb) {
  const [w, h] = [0.615, 0.71];
  k.box("black", -0.3, y + 0.17, zb - 0.035, 0.3, y + 0.55, zb); // back box with the boards
  k.box("black", -w, y, zb, w, y + h, zb + 0.03);
  k.box("blue", -w + 0.012, y + 0.012, zb + 0.03, w - 0.012, y + h - 0.012, zb + 0.032);
  k.box("rim", -0.04, y + 0.004, zb + 0.03, 0.04, y + 0.01, zb + 0.034); // logo bar
  // dashboard on the screen: header bar + 2 x 3 tiles
  k.box("wall", -w + 0.04, y + h - 0.1, zb + 0.032, w - 0.04, y + h - 0.04, zb + 0.033);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) k.box("column", -w + 0.04 + i * 0.39, y + 0.05 + j * 0.28, zb + 0.032, -w + 0.4 + i * 0.39, y + 0.3 + j * 0.28, zb + 0.033);
}

/** 55" TV on a floor pole stand with a base plate (photo 150): h = height of the screen centre, 1.8 m default */
export function tvStandParts({ h = 1.8 } = {}) {
  const k = pk();
  const y = h - 0.355;
  k.box("mesh", -0.32, 0, -0.26, 0.32, 0.02, 0.26); // base plate
  k.box("steel", -0.06, 0.02, -0.06, 0.06, 0.05, 0.06); // pole socket
  k.box("mesh", -0.03, 0.02, -0.03, 0.03, y + 0.56, 0.03); // pole
  k.box("steel", -0.035, y + 0.56, -0.035, 0.035, y + 0.575, 0.035); // cap
  for (const yy of [y + 0.22, y + 0.5]) k.box("black", -0.3, yy - 0.025, 0.03, 0.3, yy + 0.025, 0.055); // VESA rails
  k.box("black", -0.05, y + 0.2, 0.03, 0.05, y + 0.52, 0.04); // clamp plate
  tv(k, y, 0.09);
  return k.parts;
}

/** the same TV on a flat wall bracket: back of the wall plate at the local z minimum, TV bottom at y = 0 */
export function tvWallParts() {
  const k = pk();
  const zb = -0.045;
  k.box("steel", -0.25, 0.2, zb, 0.25, 0.52, zb + 0.008); // wall plate
  for (const x of [-0.2, 0.2]) k.box("black", x - 0.02, 0.16, zb + 0.008, x + 0.02, 0.56, zb + 0.02); // arms on the TV back
  tv(k, 0, zb + 0.055);
  return k.parts;
}

/** rows for TOOLS of model-line-equip.mjs: [file, NAME, th, parts] (no kind / stack needed) */
export const officeTools = () => [
  ["EQ_Desk.glb", "OFFICE DESK", "โต๊ะทำงานเหล็ก 1.5 × 0.75 เมตร ลิ้นชักซ้าย 3 ชั้น", deskParts()],
  ["EQ_Chair.glb", "OFFICE CHAIR", "เก้าอี้สำนักงาน ขาล้อ 5 แฉก", chairParts()],
  ["EQ_PcCase.glb", "PC CASE", "เคสคอมพิวเตอร์ ทาวเวอร์", pcParts()],
  ["EQ_Monitor.glb", "MONITOR 24", "จอคอมพิวเตอร์ 24 นิ้ว พร้อมขาตั้ง", monitorParts()],
  ["EQ_TvStand.glb", "TV STAND 55", "ทีวี 55 นิ้ว บนขาตั้งเสาพื้น (กลางจอสูง 1.8 เมตร)", tvStandParts()],
  ["EQ_TvWall.glb", "TV WALL 55", "ทีวี 55 นิ้ว ขาแขวนผนัง (ยกความสูงขึ้นผนังได้)", tvWallParts()],
];
