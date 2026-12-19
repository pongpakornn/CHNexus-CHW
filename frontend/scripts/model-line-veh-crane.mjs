// 6-wheel HINO 500 crane truck (white cab, red UNIC knuckle crane behind the cab, drop-side flatbed with steel coils) · นนท์'s 4-view sheet (2026-12-19)
//   Parks in the SHIPPING truck bay instead of the CHR box truck (truckFtr stays in model-line-veh-truck.mjs, unused there).
//   Split in two parts so two builders never touch the same file: craneCab (cab, chassis, wheels) and craneBed (crane, flatbed, coils).
import { frame } from "./model-line-veh-frame.mjs";
import { craneCab } from "./model-line-veh-crane-cab.mjs";
import { craneBed } from "./model-line-veh-crane-bed.mjs";

/** shared sizes (metres) both parts build against */
export const TC = {
  L: 8.4, // front bumper to the rear lamp bar
  CAB: -2.05, CAB_HALF: 1.2, // back of the cab, cab half width (without mirrors)
  CRANE0: -2.12, CRANE1: -2.82, // crane column / base frame between cab and bed
  BED0: -2.85, BED1: -8.35, DECK: 1.15, GATE: 0.5, HALF: 1.25, // flatbed: front, rear, floor top, side-gate height, half width
  AX_F: -1.25, AX_R: -6.0, R: 0.5, // front axle, rear axle (dual wheels), tyre radius (stand on y = 0)
  FRAME: [0.72, 0.95], // chassis rail bottom / top
};

/** draws the truck into kit k · (x, z) = floor point under the middle of the front bumper, dir = where the cab looks */
export function craneTruck(k, { x = 205.15, z = 4.3, dir = "+z", far = false } = {}) {
  const g = frame(k, x, z, dir);
  craneCab(g, far);
  craneBed(g, far);
}
