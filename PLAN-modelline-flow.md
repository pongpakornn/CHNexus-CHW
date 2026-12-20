# PLAN - Model Line flow: Kanban / BOM / Machine Information / Setup Center

Goal: reuse the master Model Line (one engine, `model-line/engine.ts`) in Kanban, BOM and Machine Information, each in its own view. Add-only, existing kanbans / BOMs keep working.

## Facts found (file:line)
- Zone master = `Master.ProductionZones` (ZoneCode) + `Master.ZoneModels/ZoneAreas/ZoneMachines/ZonePoints/ZoneFlows` (171_Model_Line_Master.sql:26-125). SUB ZONE exists = `ZoneAreas.Name` not NULL (175_Zone_Sub_Areas.sql:19, zoneModel.ts:8,50).
- ZoneAreas are DELETE + INSERT on every zone save (ZoneModelService.cs:281-285) -> AreaID is NOT stable, reference a sub zone by name.
- Kanban flow = `Kanban.FlowSteps (KanbanID, Seq, Zone, Point)` strings, DELETE + INSERT on save (KanbanService.cs:12, 142, 361-363); copied to `Kanban.OrderSteps` (KanbanService.cs:488, ProdOrderService.cs:202). Zone already comes from the master (KanbanService.cs:253-257, ZoneService.cs:239-247); no sub zone yet. Validation: KanbanController.cs:230-232.
- Machine -> 3D position: layout machine id = machine code (MachinePlant.tsx:25-26, `layoutMachines` plantLayout.ts:206, `placeOf` zoneModel.ts:36); `ZoneMachines.MachineCode` (171:65).
- Engine already has: flow line + arrows `setFlows` (engine.ts:101, 2692), DOM pins owned by React `setPins` (engine.ts:97, 361; used MdLinePage.tsx:177), `focusBox` (:98), `setZones` (:76). Isolation = ONE region only (engine.ts:1518, 1524). Machine badge label exists only for live data (engine.ts:247, 1636).
- OEE reuse = wraps `ModelLinePage live` (OeeModelLine.tsx:13). Machine Information = own shell on the same engine (MachinePlant.tsx:28-50), opened from EquipmentPage.tsx:493.
- BOM: `Bom.Steps.Machine` + MachineType already saved (BomService.cs:317), picker exists but free text and hidden for some step kinds (RoutingPage.tsx:264-268, 392, 659-678). House rule: no zone / station pickers in BOM (SKILL.md:114).
- Setup Center items SetupCenter.tsx:26-33, 59-75; `me.can` is a free record (auth.tsx:14); flags used below already exist in menu.ts:95-109, 349-354, 393-394. SetupModal has no link to Setup Center (SetupModal.tsx:14-29).

## In scope
1. KANBAN: optional SUB ZONE per flow step (picked from the master) + button PREVIEW MODEL LINE: only the flow's zones / sub zones framed + labelled, round markers 1..N in Seq order, line + arrows, a runner that pops (scale + glow) at 1, travels to 2, 1 settles, ... loops. 2D FlowPreview unchanged.
2. BOM: PREVIEW MODEL LINE on ROUTING: stops = steps that have a machine on the layout, in SeqNo order, START / END tags, machine code on each marker; MACHINE picker shown for every step kind, option sub-text says ON LAYOUT / not placed.
3. MACHINE INFORMATION: machine-number labels on machines only (no props / equipment), chip MACHINE NO. (default on).
4. SETUP CENTER: add missing setup pages (list in S4) + one SETUP CENTER link in User Management SetupModal.

## Out of scope (do NOT build)
- No change to OrderSteps, Workstation, Kanban Board, ProdOrder release logic. No UPDATE of existing rows. No new 3D models. No zone / station picker in BOM. No live card position ("current point" = preview loop, not real card status). No hiding of the rest of the plant in v1 (see Q1). No new permissions.

## Data model
- Script `197_Kanban_Flow_SubZone.sql` + rollback (list database/nexus first, 196 is the highest today): `ALTER TABLE Kanban.FlowSteps ADD SubZone NVARCHAR(100) NULL`. Run dry-run on Main + Local, report counts. Parts 2-4: no DB change.

## API
- `DbSchema.HasFlowSubZone` guard (pattern DbSchema.cs:370). `KStep(Zone, Point, string? SubZone = null)` so other callers compile; read / write SubZone in KanbanService.cs:142, 361-363; StepDto + CleanSteps trim 100 (KanbanController.cs:230); options add `subZones: [{zone, name}]` from ZoneAreas. SubZone must exist in that zone else 400 (Thai message).

## Slices (in order, each shippable)
- S0 engine + shared view - frontend-A (only writer of `model-line/engine.ts`): `setRunner(path | null)` (dot along the flow path, emits `stop(i)`, runs only while canvas visible + tab visible, reduced motion = static on stop 1), `setTags(ids | null)` machine labels; new pure `model-line/routeStops.ts` (step -> x,z: sub zone box centre > station machine > machine code > zone first area; unresolved = listed, not drawn) + vitest; new `model-line/RouteView.tsx` (canvas, setZones(flow zones only), setFlows, setPins markers, pop via CSS transform / opacity).
- S1 Part 3 - frontend-B: `master/MachinePlant.tsx` only.
- S2 Part 1 - backend: script 197, DbSchema.cs, KanbanService.cs, KanbanController.cs. frontend-C: `mfg/kanban/shared.tsx` (Step.subZone, FlowEditor third ComboBox), `SetKanban.tsx` (button), new `mfg/kanban/ModelPreview.tsx`.
- S3 Part 2 - frontend-D: `master/bom/RoutingPage.tsx`, new `master/bom/BomModelLine.tsx`.
- S4 Part 4 - frontend-E: `admin/setup-center/SetupCenter.tsx`, `admin/users/SetupModal.tsx`. New GROUPS: NPI, MFG (KANBAN / PRODUCTION), OEE. Items (flag): NPI SETUP incl. RESPONSE POOL + TOOLING SETUP (npiAdmin) · KANBAN MANAGEMENT = flow + formula (masterData) · SETUP BOARD (mfgKanbanBoard) · STATION ACCOUNTS (mfgStation) · PROBLEM CHECK LIST (mfgProblems) · MODEL LINE master (zone) · PRODUCT STRUCTURE BOM (ppSetup) · MACHINE / MOLD INFORMATION (equipment) · PALLET MASTER (palletControl) · WORKDAYS (maxMinCalc) · OEE ALERT SETTINGS (oee, modal `oee/_kit/AlertSettings.tsx`).
- After each slice: tester (tsc, eslint, next build, dotnet build, vitest; old kanban without SubZone saves + previews; API on a DB without script 197), reviewer + security (sonnet; S2 API), docs (db-dictionary desc + scripts.json entry 197, handbook row, skill note).
- S0 first; then S1, S2, S3, S4 in parallel (no shared files).

## Risks
- engine.ts is one 3800-line file shared by every Model Line page: one writer, additive functions only, re-test /model-line, OEE, Master, zones.
- Sub zone renamed / deleted in the master -> step falls back to the zone centre (by-name link); add FlowSteps.SubZone to `ZoneService.UsedBy` text only if cheap.
- STORE / FINAL steps (pseudo zone, Point = stock / final code, shared.tsx:90) may have no place on the plant -> shown in a "ไม่มีตำแหน่งบนผัง" list, skipped on the line.
- Runner keeps the render loop alive: must stop when modal closed / off-screen; check frame time on a tablet.
- Several zones framed at once uses `always` (meant for the edited zone, zoneModel.ts:25) - verify it accepts many.

## Open questions for นนท์
- Q1 "แสดงเฉพาะ Zone ที่กำหนด": frames + labels of flow zones only with the plant still visible (planned), or hide every machine outside those zones (needs multi-zone isolation in the engine, bigger)?
- Q2 STORE-WIP / STORE-FG / FINAL steps: where do they stand on the plant - a ZonePoint we match by name, or skip them?
- Q3 BOM: is the existing MACHINE dropdown enough, or pick the machine by clicking it on the 3D model?
- Q4 Setup Center: Logistics has no setup page found - anything else expected there?

Not checked: MeDto / UserSession flag names (taken from menu.ts), `mfg/kanban/set` vs `master/kanban` route difference, ZoneFlows reuse, 197 still free at build time.

## Decisions (นนท์ 2026-12-20) - these override the sections above
- D1 (Q1): the preview shows ONLY the flow's zones / sub zones: frame + round marker N + the zone / sub zone / store NAME (e.g. "1 STORE-WIP", "2 STORE-FG"). Zones not in the flow get no frame and no label. Machines and the plant are NOT hidden.
- D2 (Q2): STORE-WIP / STORE-FG / FINAL (and any step) are placed on the ZonePoint whose name matches. If more than one point matches (or the step could sit in several places), the Kanban flow editor shows a picker to choose which one; the choice is saved. Unmatched = listed "ไม่มีตำแหน่งบนผัง", skipped on the line.
- D3 (Q3): BOM machine selection by DROPDOWN (no 3D clicking - weak PCs): per step pick ZONE first, then a searchable ComboBox (type + pick) of that zone's machines. The zone is a UI filter only (derived from the machine's zone in the master), the machine code is saved in the existing Bom.Steps.Machine - no DB change. (Overrides SKILL.md "no zone pickers in BOM" for this filter only.)
- D4 (Q4): Setup Center also lists every SIGN / APPROVAL ORDER setup (sign flows: admin/users SignFlowPanel, PC SETUP FLOW, NPI / EDP / CHEM / others that define approvers) for admin.
- Script number: 197 is taken by another session (197_Model_Line_Structures) -> use 198 (re-check the highest number right before writing). Columns: Kanban.FlowSteps.SubZone NVARCHAR(100) NULL + Kanban.FlowSteps.MapPoint NVARCHAR(150) NULL (the chosen ZonePoint for D2, "ZONE/POINT NAME", NULL = auto by name).
- engine.ts is being edited by another session (feature/model-line-flex4): DO NOT edit model-line/engine.ts or plantLayout/stacking/snapping/useZoneModel. Build the runner / labels from the public Engine API only (setZones, setFlows, setPins, focusBay). Work tree: scratchpad/mlflow, branch feature/modelline-flow.
