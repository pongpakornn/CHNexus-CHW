# OEE machine -> 3D model machine: CONFIRMED by นนท์ 2026-12-18

Filled in `MANUAL` of `frontend/src/app/(app)/oee/model-line/oeeMap.ts` (matched by OEE machine NAME, trimmed, case-insensitive). One OEE record = ONE model machine.

| OEE name | Model id |
|---|---|
| Press 2 Zone C | PM-080-02 |
| Press 2 Zone B | PM-200-14 |
| Press 2 Zone M | PM-110-09 |
| Press 2 Zone A | PM-110-10 |
| Press 2 Robot Bracket Tilt | PM-080-10 |
| Pipe Rb 053y | RB-340-37 (robot) |
| Pipe Rb 112y | RB-340-38 (robot) |

Not used any more (stay unmapped): Press 1 NBT(Robot), Press 1 Assy NBT, Press 2 Zone CP-TEK, Press 2 Zone Ring Common.
Robots have no stroke: they get the badge + real "+N" only. Old layout guesses (whole lines) were dropped.
