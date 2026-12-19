// 10-wheel decorated Thai box truck ("รถสิบล้อแต่ง": teal tilt cab, chrome lamp crown, painted box) · from นนท์'s 4-view sheet (2026-12-19)
//   Local axes: u = across (+u = +x when dir is "+z"), y = up from the floor, w = forward (to the cab). w = 0 is the front of the bumper.
//   Split in two parts so two builders never touch the same file: cab10 (cab, chassis, wheels) and box10 (box body, rear, box-side decor).
import { cab10 } from "./model-line-veh-truck10-cab.mjs";
import { box10 } from "./model-line-veh-truck10-box.mjs";
import { frame } from "./model-line-veh-frame.mjs";

export { frame };

/** shared sizes (metres) both parts build against */
export const T10 = {
  L: 9.6, // front bumper to the rear lamp bar
  CAB: -2.35, // back of the cab
  BOX0: -2.6, BOX1: -9.45, // front / rear face of the box
  DECK: 1.3, TOP: 3.95, HALF: 1.25, // box floor, box top, box half width
  CAB_HALF: 1.2, // cab half width (without mirrors)
  AX_F: -1.35, AX_R1: -6.15, AX_R2: -7.5, // front axle, two rear axles (dual wheels on both)
  R: 0.53, // tyre radius, tyres stand on y = 0
  FRAME: [0.82, 1.05], // chassis rail bottom / top
};

/** draws the truck into kit k · (x, z) = floor point under the middle of the front bumper, dir = where the cab looks */
export function truck10(k, { x = 0, z = 0, dir = "+z", far = false } = {}) {
  const g = frame(k, x, z, dir);
  cab10(g, far);
  box10(g, far);
}
