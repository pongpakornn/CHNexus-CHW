// MODEL LINE zones (areas inside the factories) - EDIT BY HAND: rename, move or add zones here.
//   x0/x1/z0/z1 = metres in the plant axes (+X = true west, +Z = true north), the label sits at the centre.
//   First version (2026-12-15) = bounding box of the machines of that kind in the factory (placements.json);
//   the building shell has no zone names, so every name is a guess (guess: true) until นนท์ confirms it.
//   A machine's zone = the smallest zone whose box holds the machine's centre.
export type Zone = { id: string; name: string; factory: string; x0: number; x1: number; z0: number; z1: number; guess?: boolean };

export const ZONES: Zone[] = [
  // 2026-12-16: areas named by the friend's model itself (extras.glb / site.glb nodes), not guessed
  { id: "COIL-F8", name: "COIL STORE", factory: "F8", x0: 204.7, x1: 212.6, z0: -50.8, z1: -18.3 },
  { id: "STM-F9", name: "STM LINE", factory: "F9", x0: 223.4, x1: 237.1, z0: -50.2, z1: -16.0 },
  { id: "STORE-F9", name: "STORAGE", factory: "F9", x0: 212.8, x1: 223.4, z0: -56.0, z1: -2.5 },
  { id: "ED-F10", name: "ED LINE", factory: "F10", x0: 238.2, x1: 261.0, z0: -60.1, z1: -13.0 },
  { id: "CANTEEN", name: "CANTEEN", factory: "SITE", x0: -54.2, x1: -23.0, z0: -80.5, z1: -67.5 },
  { id: "OFFICE-BLDG", name: "OFFICE BUILDING", factory: "SITE", x0: -24.5, x1: 0.3, z0: -60.4, z1: 0.4 },
  { id: "MACHINING-F1", name: "MACHINING", factory: "F1", x0: -0.4, x1: 24.4, z0: -59.3, z1: -0.7, guess: true }, // 23 units: MACHINING + EDM + GRINDER
  { id: "PRESS-1", name: "PRESS 1", factory: "F2", x0: 24.4, x1: 49.6, z0: -52.4, z1: 0.2, guess: true }, // 18 units: PRESS + COIL LINE
  // นนท์ 2026-12-15: the glass-fronted room on the south wall of F2 (shell walls x 30.6..36.8, door + glass at z -53.9)
  { id: "OFFICE-F2", name: "OFFICE", factory: "F2", x0: 30.6, x1: 36.8, z0: -60.3, z1: -53.9 },
  { id: "TPS-BLDG", name: "TPS BUILDING", factory: "F3", x0: 42.3, x1: 78.9, z0: -60.3, z1: -47.0, guess: true }, // two-storey building (north_block); the friend's README calls it the TPS side, name to confirm
  { id: "PRESS-2", name: "PRESS 2", factory: "F3", x0: 48.3, x1: 72.7, z0: -42.9, z1: -0.7, guess: true }, // 29 units: PRESS + ROBOT
  { id: "WELDING-F4", name: "WELDING", factory: "F4", x0: 74.4, x1: 89.5, z0: -57.3, z1: -24.3, guess: true }, // 20 units: WELDING
  { id: "LEAK-F4", name: "LEAK TEST", factory: "F4", x0: 74.0, x1: 88.7, z0: -48.7, z1: -20.8, guess: true }, // 9 units: LEAK TEST
  { id: "BRAZING", name: "BRAZING", factory: "F4.1", x0: 86.7, x1: 116.2, z0: -57.4, z1: -16.6, guess: true }, // 9 units: AMMONIA + FURNACE (F4 / F4.1 / F5)
  { id: "PRESS-3", name: "PRESS 3", factory: "F5", x0: 115.7, x1: 130.5, z0: -57.5, z1: -17.5, guess: true }, // 53 units: PRESS + ROBOT
  { id: "PRESS-4", name: "PRESS 4", factory: "F6", x0: 131.1, x1: 155.7, z0: -59.2, z1: -16.7, guess: true }, // 58 units: PRESS + ROBOT
  { id: "PRESS-5", name: "PRESS 5", factory: "F7", x0: 154.9, x1: 178.1, z0: -49.6, z1: -21.7, guess: true }, // 9 units: PRESS + ROBOT
  { id: "PIPE-F71", name: "PIPE / PRESS", factory: "F7.1", x0: 178.4, x1: 187.8, z0: -42.8, z1: -18.9, guess: true }, // 11 units: PRESS + PIPE + WELDING
  { id: "BENDING-F8", name: "TUBE BENDING", factory: "F8", x0: 188.2, x1: 200.9, z0: -53.4, z1: -15.5, guess: true }, // 13 units
  { id: "SAW-F8", name: "SAW", factory: "F8", x0: 194.9, x1: 210.7, z0: -58.3, z1: -17.9, guess: true }, // 11 units
  { id: "DRILL-F8", name: "DRILL / TAP", factory: "F8", x0: 194.3, x1: 200.6, z0: -42.7, z1: -18.0, guess: true }, // 9 units
  { id: "MACHINING-F8", name: "MACHINING", factory: "F8", x0: 189.8, x1: 204.8, z0: -58.9, z1: -47.3, guess: true }, // 7 units: MACHINING + GRINDER
  { id: "PAINT-F10", name: "PAINT / WELDING", factory: "F10", x0: 238.0, x1: 260.7, z0: -12.4, z1: -0.2, guess: true }, // 3 units
  { id: "TOOLROOM", name: "TOOL ROOM", factory: "OFFICE", x0: -15.3, x1: 0.1, z0: -59.7, z1: -44.9, guess: true }, // 11 units: MACHINING + EDM + CMM
];

export const zoneById = (id: string) => ZONES.find((z) => z.id === id);
export function zoneAt(x: number, z: number): Zone | undefined {
  let best: Zone | undefined;
  for (const q of ZONES) {
    if (x < q.x0 || x > q.x1 || z < q.z0 || z > q.z1) continue;
    if (!best || (q.x1 - q.x0) * (q.z1 - q.z0) < (best.x1 - best.x0) * (best.z1 - best.z0)) best = q;
  }
  return best;
}
