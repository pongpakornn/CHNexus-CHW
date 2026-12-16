# PLAN — ZONE & WORKSTATION บน MODEL LINE (นนท์ OK 2026-12-16 · กำลังทำ · branch feature/model-line-master)

เป้าหมาย: หน้า Zone & Workstation แสดงเป็น Model Line · เลือกพื้นที่แล้วรู้ว่ามีเครื่องไหน · มีหน้าดูแต่ละ Zone / Group พร้อมเส้น Flow + ลูกศร · Model เดียวเป็นตัวหลัก ทุกระบบดึงไปใช้

## ตอนนี้มีอะไร
- `/master/zones` (`master/zones/ZonePage.tsx`) = ฟอร์ม + การ์ด + PREVIEW แบบกล่อง (`:44`, `:576`) · API `ZoneController.cs:55-248` · สิทธิ์ `MD_ZONE` หรือ MasterData (`UserSession.cs:76-79`)
- ตาราง `Master.ProductionZones / Workstations / LineSideStores` (script 74) · 11 Zone จาก Workload, กลุ่มเครื่องเดิม 61 กลุ่มกลายเป็น WORKSTATION (script 82) · **ไม่มีตำแหน่งบนผัง**
- Model Line: ตำแหน่งเครื่อง 365 จุดอยู่ในโค้ด `model-line/catalog.ts` (เมตร, +X = ตะวันตก, +Z = เหนือ) · Zone 24 อันเขียนมือใน `zones.ts` (17 อันเป็นชื่อเดา) **ไม่ผูกกับ Zone ใน DB**
- OEE ใช้ `ModelLinePage` + `engine.ts` ตัวเดียวกันแล้ว (`OeeModelLine.tsx:13`) → เป็น viewer กลางได้เลย ไม่ต้องสร้างใหม่
- รหัสเครื่องในโมเดลส่วนใหญ่ตรงกับ `Master.Machines` (script 104) · ที่เห็นว่าไม่ตรงมีอย่างน้อย 26 จุด เช่น `Feed_FM_*`, `PM-7.5-01_Lib`, `ADT-440-*`, `WA-340-14#2`
- ทางเดินเป็นแค่สีบนพื้น (`floor_lanes`, `engine.ts:366`) ไม่มีข้อมูลเส้น · Flow ที่มี: `Kanban.FlowSteps` (Zone + Point), `Bom.Steps` (Machine), `Workstations.NextZoneID / FinalID` → บอกลำดับได้ แต่ไม่มีพิกัด

## ใครใช้ Zone อยู่ (ห้ามพัง)
- KANBAN: Set Flow `KanbanService.cs:245-261`, ตรวจรหัส `KanbanController.cs:151,240`, Board `KanbanService.Board.cs:58,138` · หน้างาน `WorkstationService.cs:162` · STATION LOGIN `StationAccountService.cs:23,50` · Dashboard `MfgDashboardService.cs:138`
- BOM `BomService.cs:192,205` · PRODUCTION ORDER `ProdOrderService.cs:202` · MACHINE / MOLD INFORMATION `EquipmentController.cs:83,157` · PLANNING ใช้ `MachineZone` เป็นแผนก (`mfg/planning/store.ts:107`)
- ไม่ได้ใช้ master นี้: WOF, MIFC (แค่ข้อความในรูป), STORE (คอลัมน์ ZONE ของไฟล์ PENTA), OEE (จับคู่ชื่อ "Zone X" เอง)
- Kanban เก็บ **ZoneCode เป็นข้อความ** → แผนนี้ไม่เปลี่ยนรหัส ไม่ลบ ไม่ย้ายแถวเดิม เพิ่มตารางลูกอย่างเดียว ทุกระบบข้างบนจึงทำงานเหมือนเดิม

## หน้าจอ
1. **SETUP** `/master/zones`: สวิตช์ `MODEL | TABLE` (MODEL เป็นหน้าแรก · TABLE = ฟอร์มเดิมครบ เพราะ STATION LOGIN / FINAL ยังต้องใช้)
   สร้างหรือเลือก Zone → (เลือก Group ถ้ามี) → `DRAW AREA` ลากกรอบบนพื้น หรือกด `ใช้ทั้งอาคาร` · วาดได้หลายกรอบ → เครื่องในกรอบขึ้นรายการ + ไฮไลต์ทันที → กดเครื่องเพื่อเพิ่ม / เอาออก → `SAVE`
   เครื่องที่เป็นของ Zone อื่น = สีส้มบอกชื่อ Zone ต้องกดย้ายเอง · เปิดมาแล้วโมเดลเปลี่ยน = เตือน "ในพื้นที่มีเครื่องเพิ่ม / หาย n"
2. **VIEW** `/model-line/zones?zone=PRESS1` (เมนู Zone View ในระบบ MODEL LINE + ปุ่ม PREVIEW เดิม): รายการ Zone ตามแผนก → Group · กดแล้วกล้องบินเข้า เห็นเฉพาะ Zone นั้น + รายชื่อเครื่อง + จำนวน + Flow · กดชื่อเครื่อง = ซูมเครื่อง
3. **FLOW** (ใน SETUP): กดเครื่องตามลำดับ และกดพื้นตามทางเดินเป็นจุดเลี้ยว (เส้นดูดให้ตั้งฉาก) · เลือก SOLID / DASH + สี · มีได้หลายเส้นต่อ Zone · UNDO จุดล่าสุด
- มือถือ / แท็บเล็ต: ใช้ engine เดิม, รายการเป็น bottom sheet, โหมดวาด = นิ้วเดียววาด สองนิ้วเลื่อน · เครื่องไม่มี WebGL / ใช้คีย์บอร์ด = รายการติ๊กเครื่อง + ลำดับ Flow เป็นข้อความ

## MODEL หลักตัวเดียว
- รูปทรง + ตำแหน่ง = `catalog.ts` + `engine.ts` ที่เดียว (เปลี่ยนแล้ว deploy ครั้งเดียว ทุกหน้าเปลี่ยน) · Zone / เครื่องใน Zone / Flow = DB ที่เดียว ผ่าน hook `model-line/useZoneModel.ts` + `useLive(["master"])` (API ใต้ `/api/master` แจ้ง topic นี้เองแล้ว `LiveBus.cs:168-175`) → ทุกจอเปลี่ยนทันที
- แต่ละระบบใส่แค่ข้อมูลตัวเองทับ เช่น OEE ใช้ `setLive` เหมือนเดิม · Zone ใน `zones.ts` ที่มีพื้นที่จาก DB ทับจุดกลางจะถูกซ่อน ที่เหลือ (CANTEEN, OFFICE…) ยังอยู่
- engine เพิ่ม: `setZones`, `setMarks`, `setPick("area"|"point"|null)`, `setFlows` · จุดต้องแก้: ป้าย `:208`, ขนาด `boxes` `:222`, isolate `:942` (ใช้รายชื่อเครื่อง + กรอบรวมทุกพื้นที่), `focusBay` `:1905`, pointer `:1853-1885`

## DB (เพิ่มอย่างเดียว · schema Master · ทั้ง Main และ Local · dry-run ก่อน)
- **171_Zone_Model_Areas.sql** (+ rollback): `Master.ZoneAreas` (AreaID, ZoneID FK cascade, StationID NULL = Group FK set null, X0, X1, Z0, Z1, SortNo) · `Master.ZoneMachines` (ZoneMachineID, ZoneID, StationID NULL, ModelID, MachineCode NULL, Source AREA / ADD / REMOVE) · unique ModelID เมื่อ Source <> REMOVE
- **172_Zone_Model_Flows.sql** (+ rollback): `Master.ZoneFlows` (FlowID, ZoneID, FlowName, LineStyle SOLID / DASH, Color, SortNo) · `Master.ZoneFlowPoints` (FlowID, Seq, ModelID NULL, X, Z, Label) — จุดที่เป็นเครื่องยึด ModelID ถ้าเครื่องย้าย เส้นตามไปเอง
- ทุกตารางมี CreatedBy / CreatedDate / UpdatedBy / UpdatedDate + CHECK แบบ script 74 · `DbSchema.HasZoneModel / HasZoneFlows` กันกรณี deploy ก่อนรัน script · เลข 171 ว่าง ณ 2026-12-16 เช็กซ้ำก่อนสร้าง

## API + สิทธิ์ (ไม่เพิ่ม SystemID ใหม่)
- `GET /api/master/zones/model` = คน login ทุกคนยกเว้นบัญชี STATION (Model Line เปิดให้ทุกคนอยู่แล้ว) ส่งแค่ Zone / พื้นที่ / เครื่อง / Flow ไม่ส่งรายชื่อ user
- `PUT /api/master/zones/{id}/model` = `CanEditZone` · บันทึกทั้งชุดใน transaction เดียว · เทียบ `UpdatedDate` ถ้ามีคนแก้ก่อน = 409 ไม่ทับ · ตรวจพิกัด, จำนวนสูงสุด, เครื่องซ้ำ Zone · MachineCode ที่ไม่มีใน master = NULL · เขียน Activity Log
- `SaveStation` ย้าย Zone → ล้าง StationID ของพื้นที่ / เครื่องกลุ่มนั้น · กำลังแก้อยู่แล้วมี live เข้ามา = ไม่ทับงานที่แก้ แค่แจ้ง

## ความลื่น
เส้น = แถบแบนบนพื้น ขีดประ + ลูกศรเป็น InstancedMesh อย่างละ 1 draw call · ตอนเปิดวิ่งวาดครั้งเดียวตามเส้นแล้วหยุด (กด REPLAY ดูซ้ำได้) ไม่มี animation วนตลอด · ใช้ render on demand เดิม · reduced motion = ขึ้นทันที

## งานแต่ละช่วง (ปล่อยแยกได้)
| # | ได้อะไร | ใครทำ / model | ไฟล์ |
|---|---|---|---|
| S1 | กำหนดพื้นที่ + เครื่องใน Zone บนโมเดล | backend opus (schema) → frontend opus (engine) · designer sonnet ก่อนเริ่ม | script 171, `ZoneController / ZoneService / DbSchema`, `master/zones/`, `model-line/{engine.ts,useZoneModel.ts,zoneModel.ts}` |
| S2 | หน้า VIEW + Model Line / OEE ใช้ Zone จาก DB | frontend sonnet | `model-line/zones/`, `ModelLinePage.tsx`, `lib/menu.ts` |
| S3 | Flow เส้นทึบ / ประ + ลูกศร | backend sonnet → frontend opus | script 172, API เดิม, engine, SETUP + VIEW |
- ทุกช่วง: tester sonnet (จุดกลางเครื่องที่หมุน, กรอบซ้อน, เพิ่ม / เอาออก, แบ่งขีดประ + ลูกศร, 403 / 409) · tsc, eslint, next build, dotnet build + test · เปิด browser 3 ขนาด ทั้ง `/model-line` และ `/oee/model-line` · reviewer + security sonnet · docs: DB artifact, scripts.json, คู่มือ, skill · ลบไฟล์นี้ตอนปล่อย S3

## ความเสี่ยง
- `engine.ts` ใช้ร่วมกับ OEE ที่กำลังแก้อยู่ → เริ่มหลังงาน `feature/oee-realtime-truth` ปล่อยแล้ว · id ในโมเดลเปลี่ยนตอน import ใหม่ = เครื่องหลุด Zone → หน้า SETUP ต้องเตือน ไม่ลบเอง · รายชื่อเครื่องที่บันทึกคำนวณตอน SAVE โมเดลเปลี่ยนต้องกด SAVE ใหม่

## ไม่ทำรอบนี้
ลาก / เพิ่ม / หมุนเครื่องและ Import GLB (แผนที่พักไว้ รอไฟล์ .glb) · หาเส้นทางเดินอัตโนมัติ · สร้าง Flow จาก Kanban / BOM · พื้นที่ทรงอิสระ (รูปตัว L = 2 กรอบ) · ระยะทาง · overlay ของ Kanban / PC

## ต้องขอ OK (กระทบของเดิม)
1. เปลี่ยนหน้าแรกของ Zone & Workstation เป็นโมเดล และชื่อ Zone เดาบน Model Line / OEE ถูกแทนด้วย Zone จริง · ย้อนกลับ = deploy รุ่นเดิม
2. (เลือกได้) เขียน `Master.Machines.MachineZone` ตาม Zone ใหม่ = แก้แถวเดิม กระทบ Machine Info, Set Flow, BOM, Planning · ต้อง BACKUP ก่อน · แนะนำยังไม่ทำ

## คำถามถึงนนท์ (คำตอบที่แนะนำ)
1. Group = WORKSTATION เดิม (เช่น PRESS1-GROUP 1) ใช่ไหม → **ใช่** ไม่ต้องมีทะเบียนใหม่
2. เครื่อง 1 ตัวอยู่ได้ Zone เดียวไหม → **Zone เดียว** ยอดไม่นับซ้ำ
3. เส้นทึบ / ประ แปลว่าอะไร → **ทึบ = งานหลัก, ประ = ทางเสริม / ส่งกลับ / Kanban**
4. ให้ Zone ใหม่ไปแก้ MachineZone ด้วยไหม → **ยังไม่** ใช้หน้านี้จนนิ่งก่อน
5. ย้ายตำแหน่งเครื่องเองบนจอ รอแผน Layout Editor ใช่ไหม → **ใช่** รอบนี้ตำแหน่งตามไฟล์ของเพื่อน

---
# LOCKED 2026-12-16 (นนท์ OK) - this part wins over the text above
นนท์: Master Data "Zone & Station" is RENAMED to **MODEL LINE** = the one master of the whole system; zone, group and points of use are added / set on the model; every other system opens it in its own form and nobody overwrites anybody.
Answers: Group = existing Workstation · 1 machine = 1 zone · SOLID = main work, DASH = support / return / Kanban · Master.Machines.MachineZone is NOT touched · moving machines waits for the Layout Editor.

## Names and routes
- Menu label `Model Line`, page title `PRODUCT CONTROL • MODEL LINE (MASTER)`, route `/master/model-line` (old `/master/zones` redirects, query kept). Right key stays `MD_ZONE` (label text becomes "Master Data › Model Line"). API stays under `/api/master/zones`.
- View page `/model-line/zones` (menu "ZONE VIEW" in the MODEL LINE system).

## DB: ONE script `171_Model_Line_Master.sql` + rollback (schema Master, additive, guard CHR-Nexus, re-runnable, dry-run @Commit)
- `Master.ZoneModels` (ZoneID PK/FK cascade, Revision int default 1, audit columns) = one row per zone that has a model; its Revision guards concurrent edits
- `Master.ZoneAreas` (AreaID, ZoneID, StationID null, X0, X1, Z0, Z1, SortNo)
- `Master.ZoneMachines` (ZoneMachineID, ZoneID, StationID null, ModelID nvarchar(80), MachineCode null, Source AREA / ADD / REMOVE) filtered unique ModelID where Source <> 'REMOVE'
- `Master.ZonePoints` (PointID, ZoneID, StationID null, PointName, PointType WORK / IN / OUT / STORE / QC / FINAL / OTHER, X, Z, SortNo) = points of use pinned on the floor
- `Master.ZoneFlows` (FlowID, ZoneID, FlowName, LineStyle SOLID / DASH, Color #rrggbb, SortNo) · `Master.ZoneFlowPoints` (FlowPointID, FlowID cascade, Seq, ModelID null, X, Z, Label null)
- StationID has no cascade path conflict: plain FK where SQL Server allows, else cleared in code when a station is moved / deleted.

## API contract (camelCase JSON)
`GET /api/master/zones/model` -> `{ ready, canEdit, zones: [{ zoneId, code, name, color, department, active, revision (0 = no model yet), updatedBy, updatedDate, stations: [{ stationId, code, name, active }], areas: [{ stationId, x0, x1, z0, z1 }], machines: [{ modelId, machineCode, stationId, source }], points: [{ stationId, name, type, x, z }], flows: [{ name, style, color, points: [{ modelId, x, z, label }] }] }] }`
  any signed-in normal user, not STATION accounts; ready=false + zones [] when script 171 is missing. No user lists.
`PUT /api/master/zones/{id}/model` body `{ revision, areas, machines, points, flows, moves: [modelId] }` -> the saved zone object.
  right = same as editing a zone · whole set replaced in one transaction · revision differs -> 409 `{ message }` · machine already in another zone and not in `moves` -> 409 with the machine + zone names; in `moves` -> taken out of the other zone (that zone's revision + 1) · limits: coordinates finite and inside -200..500, x0<x1, z0<z1, areas <= 20, machines <= 400, points <= 100, flows <= 20, flow points 2..200, names <= 100 chars, color #rrggbb · station must belong to the zone · unknown MachineCode -> NULL · activity log · live topic "master".

## Engine contract (model-line/engine.ts, added methods; existing behaviour without them is unchanged)
- `setZones(zones: EngineZone[] | null)` null = zones.ts as today; EngineZone `{ id, name, color, boxes: {x0,x1,z0,z1}[], machineIds: string[] }` -> floor tint + label + focus + isolate use it
- `setPick(mode: "area" | "point" | null, cb)` area -> `{x0,x1,z0,z1}` after a drag on the floor, point -> `{x, z, machineId?}` on tap; camera drag is off while picking (two fingers / right button still move)
- `setMarks({ in: string[], other: string[], points: { x, z, name, type, color }[] })` highlight + pins
- `setFlows(flows: { points: {x,z}[], style: "SOLID"|"DASH", color: string }[])` flat ribbon on the floor + arrow heads, draws itself once along the path and then stops; reduced motion = shown at once
- Hook `model-line/useZoneModel.ts` (GET above + useLive master) and pure tested helpers `model-line/zoneModel.ts` (machines whose centre is inside the boxes, AREA / ADD / REMOVE merge, polyline -> dashes and arrows, toEngineZones)

## File owners (one writer each)
backend: database/nexus/171*, backend/**. frontend A (first): model-line/* except zones/, master/model-line/**, master/zones/** (redirect). frontend B (after A): model-line/zones/**, menus / labels / PermissionModal / other pages' texts, oee/model-line use of DB zones.

## MD LINE - SYSTEM (นนท์ 2026-12-16, LOCKED) - choose a system on the plant model (test page, the card launcher /systems stays as it is)
- Sidebar item "MD LINE - System" right after "Systems" on every menu that has "Systems" (lib/menu.ts) · route `/systems/model-line` · title `SELECT SYSTEM • MD LINE` · everyone who can open /systems (station accounts are sent to their page like /systems). Only ONE of the two sidebar items may look active.
- The whole plant model as on /model-line (same quality, buildings on, zone labels, FACTORY tabs, ALL, search of zones / systems) but the angle is FIXED: no rotation by mouse, touch or keyboard; drag = pan, wheel / pinch = zoom, tabs fly to a factory at the same angle. Nothing else on screen: no machine legend, no machine panel, no PLAY, no sim.
- Only SYSTEM PINS are shown: speech bubble like นนท์'s picture (white pill, dark outline, tail pointing at the spot, system art in a round frame left, name bold + sub below). Tap = open the system (same href rule as the launcher card: first allowed page). A system the user may not open = pin hidden. SOON systems (NPI, DMS) = ON PLAN alert like the launcher.
- EDIT (button SET SYSTEMS, only canEdit = Me.CanEditZone): tap a spot on the model (ground, building or machine) -> house modal "เลือกระบบสำหรับจุดนี้" with the system cards -> pin appears. Tap a pin in edit mode -> CHANGE SYSTEM / MOVE / REMOVE. One set of pins for everybody, live (topic "master").
- A system may have several pins; a pin has one system.
- DB script `172_System_Pins.sql` + `_rollback.sql`: Master.SystemPins (PinID INT IDENTITY PK, SystemKey NVARCHAR(40) NOT NULL, X FLOAT, Y FLOAT, Z FLOAT NOT NULL, CreatedBy, CreatedDate, UpdatedBy, UpdatedDate) same style as 171; when the table is created it gets ONE example row: SystemKey `master` on the CANTEEN building (as in the picture).
- API (route `api/master/system-pins`, live topic "master" by the existing middleware): GET -> `{ ready, canEdit, pins:[{ id, systemKey, x, y, z }] }` (any signed-in non-station user) · POST `{ systemKey, x, y, z }` -> pin · PUT `{id}` same body -> pin (404-style message when it is gone) · DELETE `{id}`. Rules: systemKey `^[a-z0-9-]{1,40}$`; x, z in -200..500; y in 0..60; at most 60 pins. Activity log MASTER_SYSTEM_PIN. Right = Me.CanEditZone.
