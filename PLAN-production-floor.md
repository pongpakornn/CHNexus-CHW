# PLAN — Production floor redesign (Kanban · หน้างาน · Final · Dashboard)

นนท์ 2026-12-03. Replaces the line-side store idea: buffers are now STORE-SUB / STORE-FG; FINAL = a workstation-type point.
Every slice ships alone (feature/<name> → merge --no-ff → push → .56 → handbook row). Style = existing CHR-Nexus pages,
useLive realtime (changed rows only), responsive desktop / tablet / phone. DB = CHR-Nexus only, scripts 116+ with rollback.

## Rules from นนท์ (decided)
- 1 Kanban = 1 Box = PackSize pcs of its part. UPDATE adds 1 pc; at PackSize the card is complete and waits at the buffer point
  (STORE-SUB or STORE-FG) until the responsible person orders it into the next flow step.
- FINAL stays the last flow point but works like a workstation (operator screen), not a store scan.
- Store Sideline is cleared. Flow store points = STORE-SUB or STORE-FG only (นนท์ will choose per point later).
- Efficiency on the workstation screen = only the point this device is logged in to.

## Slices
| # | Slice | Main files | Agent |
|---|---|---|---|
| S1 | Clear Store Sideline: delete 5 empty stocks (STORE-SL ×4, FINAL-EDP) + 5 LineSideStores rows, NULL Workstations.StoreID/FinalID, rewrite KBCHA-0001/0002 flow store steps → STORE-SUB (backup tables + rollback). Zone page: point type LINE-SIDE → STORE (SUB/FG) · FINAL = workstation. Store (Max-Min): remove SIDELINE / FINAL groups (Store, Dashboard, StockEditor, StoreController, StockService), stop auto-creating cards (ZoneController). Kanban "STOCK SIDE LINE" → "STOCK SUB". | script 116, ZonePage, StockCards, StockEditor, DashboardPage, Store/Stock/Zone controllers, KanbanService, StockReceive, shared, FlowPreview | backend (opus, data delete) + frontend (sonnet) |
| S2 | Kanban Management: KANBAN TYPE (lookup table Kanban.KanbanTypes, seeded สั่งผลิต PRODUCTION / สั่งเบิก WITHDRAWAL) on the form + type filter chips/Select + SET FLOW / PREVIEW buttons in the house PREVIEW FLOW style. | script 117, master/kanban, SetKanban, KanbanService | frontend (sonnet) + small backend |
| S3 | Sidebar MANUFACTURING: SYSTEMS → DASHBOARD → PRODUCTION PLANNING → PRODUCTION (หน้างาน, FINAL) → KANBAN (last). | lib/menu.ts, Shell | main |
| S4 | Employee QR card: User Management › EXPORT menu → PRINT EMPLOYEE CARD (pick users, preview, cards per A4 select, PRINT + PDF), card like Packing Card: QR + UserID, FullName, Position, Division (ฝ่าย), Section (แผนก), Department (หน่วยงาน). QR = signed text `CHR-EMP:<UserID>:<sig>` so a typed UserID cannot log in. | admin/users, copy EXPORT SELECT QR PDF code | frontend (sonnet) + backend sign endpoint |
| S5 | Station login (point device) + operator card scan: device logs in once as the point, then the screen asks for an employee card scan; operator shift logged (Kanban.StationSessions). | script 118, Auth, WorkstationController | backend (opus, auth) + security review (opus) |
| S6 | Master Data › DOCUMENT CONTROL: table page, CUSTOMER select → PART A / PART B / PART NO / PRODUCT NAME (only that customer's parts, any one fills the rest), IMPORT per doc type: Q-POINT, WI - การปฏิบัติงาน, WI - สิ่งผิดปกติ, OPERATOR SKILL, PACKING STANDARD (PDF / image, versioned, stored under Storage DocumentsRoot). Kanban create form shows the 5 docs of the chosen part automatically. | script 119 Nexus.PartDocuments, Controllers/Master/DocumentController, master/documents, SetKanban | backend (sonnet) + frontend (sonnet) |
| S7 | หน้างาน redesign: top = collapsible KANBAN BOARD strip of this point (jobs + planned start), left = document viewer (Q-Point of the selected kanban's part, dropdown top-right for the other 4, PREVIEW full screen), right = operator panel: pick a kanban card → START / UPDATE (+1 pc, box fills with animation) / NG / BREAK / REPAIR / CHANGEOVER, efficiency of this point only. Box full → card to buffer (STORE-SUB/FG) "รอสั่งผลิต". FINAL uses the same screen. | workstation/*, WorkstationService, script 120 (pcs counter) | backend (opus, production data) + frontend (sonnet) |
| S8 | Kanban Board: grouped by ZONE and GROUP, today only by default + date picker for history; buffer column shows complete cards waiting; หัวหน้าหน่วย (new right) assigns / orders cards to a point. | KanbanBoard, KanbanService | frontend (sonnet) + backend |
| S9 | Production DASHBOARD: whole-floor overview, GROUP view → ZONE Select → efficiency cards of each logged-in point, click a point = read-only live view of that point + BACK. | mfg/dashboard, reuse IntelCharts / KpiCard / Panel | frontend (sonnet) |

Order: S1 → S2 → S3 → S4 → S5 → S6 → S7 → S8 → S9 (S4/S6 can run beside S2/S3 — different file areas).
Each slice: build checks (tsc, eslint, next build, dotnet build) → reviewer (sonnet; opus for S1/S5/S7) → release.

## Rights (registered in code, never scripted)
MFG_WORKSTATION (exists) · MFG_KANBAN_ASSIGN (หัวหน้าหน่วย: assign / order cards) · MFG_DOCS (Document Control import) · MFG_DASHBOARD (view).

## Open questions (see chat)
Station login model · Kanban types list · NG counts into the box? · what หัวหน้าหน่วย can do on the board · document file types / storage.
