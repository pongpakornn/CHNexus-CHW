# OEE machine -> 3D model machine: CANDIDATES (ยังไม่ใส่ใน MANUAL, รอนนท์ยืนยัน)

How to confirm: นนท์ checks a row, then we fill `MANUAL` in `frontend/src/app/(app)/oee/model-line/oeeMap.ts`:
`MANUAL["<OEE machine key>"] = ["PM-..", "PM-.."]` (one OEE record -> several model machines, in line order; ONLY the last one floats "+PCS", all of them stroke at that record's CT and state).
OEE key = the FiSMaC machine key (not the name), so check the key when filling.

Evidence used: positions in `model-line/catalog.ts` (x = west, z = north), zone signs in `props.json`
(SIGN ZONE C x119 / SIGN ZONE B x125 / ZONE SIGN (J) x136 / ZONE M SIGN x149), the robot lines of `robotLine.ts` (`buildLines`, ways-out in `zoneOut.json`:
B = RB-340-42, C = RB-340-53, J = RB-340-83, K = RB-340-101, M = RB-340-76), and props near the lines. No production data was used, so everything below is a GUESS from layout.

## Already mapped by name (Prg / Transfer)
Press 1 Prg 200-19 / 200-31 / 300-02 / 300-04 / 300-07 / 400-02, Press 1 Transfer 250-02, Press 2 Prg 150-12 / 80-08 / 200-09 are tested in oeeMap.test.ts.
Press 1 Prg 200-16 -> PM-200-16 exists in the model (39,-43) so it maps too (not in a test yet).

## Candidates

| OEE name | Candidate model ids (line order, last = shows +PCS) | Why | Confidence |
|---|---|---|---|
| Press 2 Zone C | PM-110-13, PM-110-14, PM-110-15, PM-080-05, PM-080-02 | SIGN ZONE C (+ notice, chuter, counter) at x119-123 z-16 = exit end of robot line RB-340-48..53 (presses x120, z-28..-20); way-out of zone C is PM-080-02 | HIGH (sign + way-out agree) |
| Press 2 Zone B | PM-200-10, PM-200-11, PM-200-12, PM-200-13, PM-200-14 | SIGN ZONE B + PART SLIDE ZONE B at x125-128 z-16 next to line RB-340-44 (presses x129, z-29..-20); way-out RB-340-42 -> PM-200-14 | HIGH |
| Press 2 Zone M | PM-400-03, -04, -05, -06, -07, -08, PM-200-17, PM-200-20, PM-110-09 | ZONE M SIGN x149 z-23 + ring / disc tables + welder jigs x151-153 z-22 beside line RB-340-102 (presses x154, z-54..-20); way-out RB-340-76 -> PM-110-09. Zone may be only the south part (PM-200-17, -20, PM-110-09): ask นนท์ | MEDIUM (which presses belong to M) |
| Press 2 Zone A | line RB-340-66: PM-080-16, PM-080-17, PM-080-09, PM-080-15, PM-080-07 (x129, z-56..-48) OR line RB-340-46: PM-080-10, PM-200-27, PM-200-29 (x145, z-48..-42) | the only two robot lines without a zone sign; NO "ZONE A" sign in props.json; letters do not run in x order (C120, B129, J132, K141, M154) | LOW, need นนท์ |
| Press 2 Zone CP-TEK | same two lines as Zone A | no sign and no CP-TEK word in the model; leftover lines only | LOW |
| Press 2 Zone Ring Common | PM-200-17, PM-200-20, PM-110-09 (south end of line M), or welders SW-340-38 / SW-340-58 | RING TOTE WELDER / RING TABLE / DISC TABLE props at x151-153 z-21..-22 = south end of line M | LOW |
| Press 2 Robot Bracket Tilt | one press of the un-zoned robot lines (RB-340-46 or RB-340-66 line) | "Robot" = press worked by a robot; those two lines are the only ones left | LOW |
| Press 1 NBT(Robot) | PM-200-33 (robot RB_PM_200_33_Nachi, model `RobotNachiHandlingNbt`) first; else PM-300-05 (RB-340-33) | robot model of these presses is literally Nachi handling NBT; NBT robots RB-340-28..33 at x70 z-41..-19 beside PM-300-05 / 300-06 / 350-01 / 400-01 / 800-01 (Press 1, x67) | MEDIUM that it is an NBT-robot press, LOW which |
| Press 1 Assy NBT | SW-340-xx spot welders x75-81 z-30..-43 (SW-340-11 / 12 / 15 / 22 / 23 / 29 / 32 / 35 / 40 / 45 / 47 / 49 / 50), or TIG WA-340-12 / 25 | "Assy" = assembly = welding; NBT pallet props at x143-147 z-15..-25 (FX-KM-NBT-*, FX-K-NBT-136), so also look near PM-150-04 / 05, PM-200-28 (x141) | LOW |
| Pipe Rb 053y | pipe-cell robot RB-340-37 / 38 / 39 (x193-196 z-17..-30, beside tube benders BD-340-05 / 21 / 14 / 15) | PIPE / TUBE BENDER machines + Kawasaki robots sit together at x190-199; "Pipe" + "Rb" (robot); 053y probably a part / machine no. | LOW |
| Pipe Rb 112y | pipe-cell robot RB-340-16 / 19 (x175-177 z-23..-27) or RB-340-34 (173,-31) | second pipe-robot group west of the benders, near RO-340-01 / 04 / 06 / 09 (x181-187) | LOW |
| Assy Back plate LH | SW-340-38 (154,-21) | KANBAN POST BACK PLATE at x168 z-18; spot welders SW-340-38 / 58 at x154 z-21..-22 | LOW |
| Assy Back Plate RH | SW-340-58 (154,-22) | pair of the one above (LH / RH = two welders side by side) | LOW |

Welders and robots are NOT presses: they have no stroke, they only get the badge + real "+N" when the real count rises (engine keeps that for non-press machines).

## Not in the OEE list but drawn as zones
Zone J (line RB-340-88: PM-200-36, -26, -34, -35, PM-200-30) and Zone K (line RB-340-91: PM-400-10..15, PM-200-28, PM-150-04, PM-150-05, PM-200-15, PM-110-03): no OEE record with these names, so they stay still.

## NOT sure / not checked
- Whether one OEE zone record covers ALL presses of the robot line (Zone M has six 400-ton presses) or only some: check on the floor.
- OEE keys of these records (I only had names).
- MANUAL list order = `buildLines` press order; last id = way-out press (C PM-080-02, B PM-200-14, M PM-110-09) shows the +PCS.
- In a line the slowest CT leads the line rhythm; if the OEE records of one line had different CTs they would not all stroke at their own CT.
