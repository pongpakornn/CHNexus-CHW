---
name: chr-nexus-house
description: CHR-Nexus house rules learned from นนท์ — how pages, systems, imports, flows, permissions, DB scripts and releases are built in this repo. Use for ANY build/fix in CHR-Nexus (frontend/, backend/, database/) before writing code, so new work matches existing systems. Updated after every release (see CLAUDE.md "Skill learning").
---

# CHR-Nexus house rules (learned, keep short)

## Systems and pages
- New system = launcher card (SystemsPage GROUPS, grouped by Capacity Workload department name, Thai sub-title) + SystemDef in `lib/menu.ts` + own sidebar label in `Shell.tsx` + landing page of cards like `/pc` and `/logistics`.
- Copy the nearest existing page: list/plan grids → `pc/wof`; import modal → `pc/wof/DeliveryFile.tsx` / `logistics/delivery/ImportModal.tsx`; Excel actions → `ActionMenu` like Forecast/Order (EXPORT, 📂 FILE, TEMPLATE, IMPORT).
- Imports are always two-step: preview card (NEW / CHANGED / SAME / ERROR, old → new) via `components/import/ImportReview` then apply; cache uploads with `_uploads.Put/Get`. A soft check (e.g. Max-Min BOX guard) = INVALID row with `confirm: true` → ✔ ยืนยันใช้ button, keys sent as `confirm` and cleared server-side; hard errors stay blocked.
- Back buttons: `WofBack` pill style (same family as `.sys-back`), never a plain gray button.
- Flow / approval previews: reuse `components/flow/FlowDiagram` (Zone preview look, `holdAt` ripple on the current step); never a second renderer.
- Approval/sign flows: `components/flow/ApprovalFlowPreview` (`ApprovalFlowButton` + `approvalColumns`) — PREVIEW FLOW button next to every flow.
- Realtime refresh: merge with `lib/liveRows` (`mergeList` / `mergeByKey` keep unchanged row objects, `flashKeys` highlights changed rows); subscribe to the screen's own topics, never the global `data` topic. Next slices: PLAN-realtime.md.
- New SystemIDs for an existing area: `old flag OR new key` so nobody loses access.
- Analytics dashboards (CIMS › STOCK INTELLIGENCE): read-only, real data only, show a DATA COVERAGE note instead of guessing; every tile / chart mark filters the table with the SAME predicate the Excel export uses; KPI tiles say whether they count incidents or parts.
- Dashboards: นนท์ wants many modern chart types with draw-in motion + a strip of small product cards (image, status, qty vs MIN/MAX, reason) that open the part drawer. Chart kit = `cims/stock-intel/IntelCharts.tsx` (Gauge, Donut, Rings, AreaChart, Columns, Heatmap, Treemap, Scatter, Lollipop, Bullets, CountUp); reuse it before writing a new chart.
- Dashboard look = Forecast / PP dashboards: every chart in a `Panel` (`cims/stock-intel/IntelPanel.tsx`: purple icon ChartHeader + CHART/TABLE switch), KPI = `KpiCard` (Store StatCard look: gradient badge, count-up, share pill, sparkline); monthly bars reuse `MonthChart` (names/hide), customer share reuses `CustomerDonut`. Plain `Card` + title is the old look.
- นนท์ likes dashboards as ONE page (sections + sticky section nav, table at the bottom; a KPI/chart click filters it and glides down), motion = CSS only (shared kit `components/motion/Reveal.tsx` + `reveal.css`: `<Reveal i>` adds data-in on scroll after the splash, `.si-*` marks glide, `<CountUp>`, `useSeen` to start JS charts; every dashboard uses it - new dashboards too). Page CSS that sets `transition` on the same element overrides `.si-*` - keep the doubled-class rules in reveal.css; framer per-mark entrances felt janky. Chart colours = blue / navy / violet / pink palette (`PAL`, colour follows the entity); status colours: dark green over MAX, green above MIN, yellow at MIN, red under MIN. He loves the SCAN ACTIVITY heatmap (keep its navy tone).
- Absurd scan quantities (barcode typed into the qty box) are excluded from analytics by a rule (`StockIntelRules.SuspectQty`) and listed as SUSPECT, never silently fixed in data. Steel type (Nexus.Parts.SteelForm M/S/C) of STORE-MAT / PANTA comes from ERP .10 SD05PDDS.FPDCOLOR (COIL / SLIT / SHEET, SELECT only); other groups (SCARP, CHAI...) stay as they are. Unit per part = Nexus.Parts.Unit (KG / TON / SHEET / PCS, from ERP FUNITM, Kgs.->KG). Check earlier นนท์ decisions (e.g. script 85 group by CATEGORY) before switching a stock setting; ask if it reverses one. Subagent claims "exposed in JSON": open the anonymous Row() mapper, it was missed once. Deleting such rows only when นนท์ asks: copy to a backup table first, rollback script restores with IDENTITY_INSERT.
- Search boxes: word-split AND over every visible text column + suggestions ranked prefix-first (`Services/Products/PartSuggest`).

## Data rules
- Write only CHR-Nexus. ERP .10 / StorePC = SELECT only (EDP lives in CHR-Nexus now); other don't-touch systems: SELECT + copy into CHR-Nexus. Every DB script also runs on นนท์'s local DESKTOP-TJ7525D\SQLEXPRESS / CHR-NEXUS (user-secret ConnectionStrings:Local; full re-sync any time: `bash tools/LocalDbSync/run.sh build` then `swap`; old local kept as CHR-NEXUS_old_<date>, never dropped). Every data change นนท์ asks for = a Thai-explained reusable script + an entry in docs/db-dictionary/scripts.json (SCRIPT LIBRARY). Nexus.Permissions shared with CIMS: never script permission rows; register SystemIDs in code.
- Shared stocks (`Stocks.SharePartsFrom`, e.g. STORE-COAT/ZINC use SUB/FG parts) are hidden from the Master Data sidebar; separate stocks show.
- WOF: several W/O per plan-month (`WoSeq`), each with own cells + approvals; AUTO fills W/O #1 only; Stock (ST) = STORE-FG daily scan IN, manual cells (`IsManual`) never overwritten.
- WOF plans have ProdSource (EDP = AUTO pulls PROD from EDP, NONE = typed by hand); add new types in one place (`ProdSources` in WorkOrderFollowService + `PROD_SOURCES` in lib/pcwof.ts + DB CHECK). AUTO itself is a per-user setting (UserSettings WOF_AUTO).
- Excel plan images: convert .xls via Excel COM to .xlsx, map drawing anchors to item blocks (block starts where col D = "OR"), skip images reused across blocks; save to `<ImagesRoot>/<STOCK>/<STOCK>-NN.ext` and fill ImageFileName only where blank. Part B = STORE-SUB part by PartB code.
- DB scripts: `database/nexus/NN_Name.sql` + `_rollback.sql`, CHR-Nexus guard, re-runnable, print counts; dry-run wrapped in BEGIN TRAN … ROLLBACK (`-f i:65001,o:65001`, Windows path via `cygpath -w`) before running.
- Status changes (send / sign / reject) re-check status under `UPDLOCK, HOLDLOCK` inside the transaction.

## Pitfalls seen
- Stock writes from Store pages (ADJUST OUT etc.) go through ScanService.UpdateStockOut, never their own SQL: one ScanTransactions row, STORE-FG mirrored only by StorePcWrite, Kanban OnFgOut fires too. PCS cuts = loose pieces only (Quantity - BoxQuantity*Pack) or boxes and pieces drift. STORE-FG list hides by StorePC IS_SHOW_MST -> no HIDE on FG.
- EDP.PlanHeaders.SHIFT is 'DAY' / 'NIGHT' (not D/N); ACT pcs only on IS_DONE=1 cards.
- Scripts with filtered indexes need `SET QUOTED_IDENTIFIER ON` (sqlcmd default is OFF); with XACT_ABORT ON a failed dry-run aborts the outer tran — check nothing was left.
- Customer display name = Master.Customers (CustomerNameThai → CustomerName → code); short codes (ZF, HMMT) may have no name.
- Show people by Nexus.Users.FullName, never raw UserID.
- Bash heredocs eat backslashes in UNC paths → use `//192.168.10.56/...`.
- `sed -i` on CRLF files can rewrite line endings only → edit with Python `newline=''` and assert the match count.
- Excel sheets may repeat a part (other P/O) and contain TOTAL rows → keep blocks by order, skip TOTAL.
- View state that lives in the query (`?owner=`) must be read from `useSearchParams`, not `useState(() => params…)`: a Link/BACK to the same page only changes the URL.
- Never keep a build output folder (`publish/`) inside a .NET project folder without `DefaultItemExcludes`; it gets re-published into itself.
- Check API response shapes against the frontend types (string vs number ids, object vs string `signedBy`).
- Shared-part stocks (SharePartsFrom set: COAT, ZINC) are set up by copying STORE-COAT, never listed in Master Data stock filters/sidebar; stock groups = NULL (STORE MAX-MIN) · COATING (shown "SUBCONTRACT STORE") only.
- Production flow (script 116, นนท์ 2026-12-03): no line-side stores. Flow points = zone workstation · STORE (STORE-SUB / STORE-FG = buffer where a full Kanban waits) · FINAL (workstation-type operator screen, no stock card). 1 Kanban = 1 box = PackSize pcs, updated 1 pc at a time.
- Shop floor (นนท์ 2026-12-03): operators never log in, they scan the employee card (versioned QR, CANCEL CARD → reissue); the device logs in as a station account bound in Zone › STATION LOGIN; personal accounts open หน้างาน only for หัวหน้า Control (MFG_KANBAN_ASSIGN) / Admin; หัวหน้า assigns each card to a machine (ASSIGN / drag on Kanban Board).
- Files shown in an iframe: the API sends X-Frame-Options DENY → fetch as blob and frame a blob: URL. Signed QR / credentials need an edit right, never a view right.
- Stock MAX / MIN are stored in the unit the stock compares by (MaxMinBasis BOX = boxes): a MAX that equals box x PackSize in a BOX stock is a PCS entry -> red status forever; check this first when "MAX / MIN looks wrong". Store import blocks such rows (`StoreMasterImportService.LooksLikePcs`, pack >= 20); the table row edit is the escape hatch. STORE-SUB PartCode "-" is shown as PART B via `codeOf` (display only).
- A wide desktop table that suddenly shows as cards = FitTables stacked it (too many columns): add `data-stack` (table on desktop / iPad, inner scroll) + narrow wrapping headers, sticky first column. Printed cards (employee card etc.) reuse the Pick List `pk-card is-a4` grid with fr rows so they fit every cards-per-A4. Long point / machine lists: pick ZONE first, then the point (both ComboBox).
- MFG rights: MFG_KANBAN (Kanban pages) · MFG_WORKSTATION (VIEW open / ADD use หน้างาน) · MFG_KANBAN_ASSIGN (หัวหน้า Control) · MFG_DASHBOARD (Production Dashboard, OR MFG_KANBAN / ASSIGN). Coating flow words (นนท์): IN STORE-COAT = รอส่งชุบ · OUT = ส่งชุบ · IN STORE-ZINC = พร้อมใช้งาน.
- Two service writes that must land together (row + STATION LOGIN): wrap in TransactionScope with ReadCommitted (default is Serializable); sequential same-string connections stay local (no DTC).
- Part documents (Document Control) anywhere else = read-only reuse of GET api/mfg/workstation/docs/{partId} + docs/file/{docId} (DocView guard) and mfg/kanban/PartDocs or the workstation DocViewer; never a second upload path.
- `q` helper output is cp874: Thai survives but symbols (₂ ³ ᵗ) become "?" → for data copies verify with a cross-DB join against the source (exact match count), fix from the source.
- Live timers: the server sends `since` + `serverNow` (DB clock, no timezone) and stats already include the running segment up to serverNow → the client ticks from (serverNow offset) and adds only the seconds since the response (no double count).
- "Stock missing from a picker" is usually per-stock rights (SystemID = stock code in Nexus.Permissions, shared with CIMS): check the user's rows before changing filters; never script rights.
- Big lists (Machine Information 1,000+ rows) use the Customer Information Pager (50 / page), never render everything.
- Porting one of นนท์'s demo repos (flow-master, CHR-MIFC): clone read-only to scratchpad, keep its features and API shapes, drop its own login/name dialog/local mode/SignalR (use CHR-Nexus login, Mifc-style schema in CHR-Nexus, useLive), keep the canvas look he likes but chrome in house style; split team by file area (backend · list+canvas · tools/guide/menu).
- sqlcmd sessions default QUOTED_IDENTIFIER OFF → writes to tables with filtered indexes fail there (Msg 1934) though the app works; add `SET QUOTED_IDENTIFIER ON` in manual checks.
- MIFC / React Flow: every MifcNode handle is type "source" → any ReactFlow that shows MIFC nodes needs `connectionMode={ConnectionMode.Loose}` or no edge is drawn; read-only canvases still need onNodesChange(applyNodeChanges) for measured sizes.
- Keyboard shortcuts: read `e.code` (KeyF…) not `e.key` — users type on the Thai layout (F = ด); "is a dialog open" = a [role=dialog] with getClientRects().length > 0.
- Long dashboards: no backdrop-blur on sticky bars, no `infinite` decorative animations, React.memo big tables/cards, useDeferredValue for search boxes that re-filter charts.
- Printed cards that must scan like a supplier label: add a NEW Barcode Format for our own QR (never edit the supplier one), QR text built from a per-stock field order + separator set in ADMIN; STORE-MAT parts are found by supplier NAME (spec + size), so that text goes in the QR even when the card shows the part name. Label with master coil but no number coil = 1 whole master coil.
- PANTA -> STORE-MAT: deduction is by coil / master coil, the receiving STORE-MAT code comes from spec + slit width (one master = several widths = several codes), never from the master coil; a deduct label never receives a part that lives only in the source stock (goes to NOT DEDUCTED). Before changing the scanner, replay all real labels old vs new code in TEST MODE (0 diffs). NOT DEDUCTED clean-up = approve the ready ones, Status CLEARED for the rest (backup first).
- Barcode formats: the scanner tries formats in FormatName order and keeps the first that finds the part → a format with fewer fields must sort AFTER the longer one (StoreFG 8 fields before StoreSUB 7); format edits are not logged, so restore from the CHR-Nexus-Test copy / a backup table. SUB parts (PartCode "-") are found by PART B (StoreSUB MatchBy PARTB); a label fitting several formats goes to the one with more MinFields; duplicate codes in the receiving stock pick the part shown there.
- Modal renders through a portal to <body> (a parent z-index like .stk-head z-40 trapped it under the top bar z-48); keep new full-screen windows portaled too.
- Layers: Modal z-[90] (backdrop closes on mousedown) · Dialogs z-[95] · Toasts z-[100]. A full-screen window opened from inside a Modal goes at z-[92] and calls `pushOverlay()` so ESC closes only it.
- sr-only inputs need a positioned parent (`relative`): otherwise focusing them scrolls the overflow-hidden Modal panel (footer floats, half the modal goes blank).
- Card reordering = drag-and-drop with @dnd-kit (rectSwappingStrategy + DragOverlay, Touch delay ~220ms, reduced motion off), like EDP DragGrid / Store SORT STOCKS; never up/down buttons only.
- Renaming a stock code: Stocks.StockCode + SharePartsFrom lists + Nexus.Permissions SystemID + Kanban Flow/OrderSteps.Point + CHECK CK_FlowSteps_Point + code literals (script 149 pattern); scan every text column for the old code first. CIMS WPF is retired (2026-12-09).
- Image files live on the .56 share `2. CHR Nexus - Images/<STOCK>/<STOCK>-NN.ext`; moving them = copy + byte-compare + DB path update (backup table) first, delete the old folder last; check name collisions (old STORE-WIP folder held STORE-CPN images). Bash heredocs mangle UNC backslashes in Python too - use `//host/share` paths.
- 'No code' parts: any PRODUCT CODE without letters/digits ('-', '-.') shows PART B (codeOf / partLabel).
- Stock editor checkboxes use `<Checkbox variant="round">` (indigo); other screens keep the default .cbx look.
- Thai text piped to `python -` via stdin is mangled by the console codepage → put Python edit scripts with Thai in a UTF-8 file, or use the Edit tool.

- T-SQL: SUM(CASE ... EXISTS(...)) fails (Msg 130) -> OUTER APPLY a flag column and test it in the CASE. Coating flow ignores ZINC IN rows cut from another stock (StockTransfers.FromStockID <> COAT).

- Documents on shop-floor screens: `components/files/PdfPages` (pdf.js, white sheet, fit="page") - no browser PDF toolbar; PREVIEW = only the document over a blurred backdrop (no Modal frame). Full viewer `PdfFrame` stays for admin pages.

- Full-screen popups must `createPortal(..., document.body)`: cards / page motion use transform, which traps `position: fixed` inside the card (happened with workstation PREVIEW). Shared viewer = `components/files/DocPop` (sheet only, several files ‹ ›).
- Uploaded files go under `Storage:ImagesRoot` (\.56 .... CHR Nexus - Images\<Folder>\) like part images, with the old local folder kept as a read fallback.
- Station-only users (only WORKSTATION right) land on the workstation page: `stationOnly(can)` in `lib/menu.ts` drives `startPage` + the SystemsPage redirect; their exit button = logout, others go back to /systems.
- House `Select` menus cap their height to the space left in the viewport, scroll inside and open upward when < 220px below: never give a menu a fixed tall max-height.
- `SELECT ... INTO #tmp` with SqlParameters runs inside sp_executesql and the temp table is gone after that call: build session temp tables in a parameter-less command (ints inlined) before the parameterized queries.
- Menu `soon: true` hides a system from `stationOnly` / `startPage`; open menu items without `can` are seen by everyone, so start-page logic counts only pages behind a right. Sub-groups go INSIDE one dropdown with `caption` headings on the first child (MANUFACTURING: PRODUCTION PLANNING / PRODUCTION / KANBAN), never as loose top-level items; one menu entry per page.
- Check the BUG LOG (`Nexus.BugLogs`, newest LastAt) first when นนท์ shows an error popup: it has the exact SQL / stack.
- Kanban Board look นนท์ wants = WORKLOAD table (dark sticky name column #52525b, dark 30-min slot header, NOW purple #4c1d95, past gray) with rows = machines of the zone; cards stack "x N ใบ" per order/slot/state, status colour drives bar + pill. Check git history (first version) when he says "แบบเดิม".

- Stock CODE is locked after create (FlowTo / SharePartsFrom / Kanban flows / Permissions match by code); only the NAME is renamable. Find a special stock by a flag (e.g. `WritesStorePc` = STORE-FG), never by its code text.
- One-stock flow = FlowTo = own code (SUBCONTRACT stores only): IN waiting · OUT sent · RETURN ready, RETURN there does not add stock. Workstation: in-line FG = one press fills the box (server decides), FINAL per piece; problem reasons = Kanban.ProblemReasons (OEE DOWN TIME).
- Machine groups = Master.Machines.MachineName (e.g. "เครื่องปั๊ม (Press Machine)", codes PM-*); planning screens read `/master/machines/plan` (ACTIVE only, any signed-in user).
- Thai literals in edit scripts: never pipe through stdin and never put `\n` escapes in a heredoc'd Python string (became real newlines in C#) - use the Edit tool for Thai one-liners.- Kanban actions that move cards (dispatch / assign / recall) re-check the step under `UPDLOCK, HOLDLOCK` so a double press or retry is a no-op; a stack = one bulk endpoint in one transaction (never N single calls); every one can be recalled until work starts (recall to step 1 = back to QUEUE). Cards carry over midnight; time logs split per day (IDLE counts today only).
- Machine pickers in planning = press machines only (`EquipmentController.IsPress`: name starts with "เครื่องปั๊ม" or contains "Press Machine"; "Compressor" / "ปั๊มลม" must not match). `[HttpGet]` must sit directly on the action, not on a helper above it.
- Shop-floor FG (button / F key) saves at once, NO confirm (นนท์ 2026-12-06: confirm per box wastes time); guard double fire with a busy ref + reqKey instead; no double-click shortcuts that save; touch targets 44px.
- Kanban types live in Kanban.KanbanTypes (PRODUCTION / WITHDRAWAL / SETUP); SETUP card time logs as CHANGEOVER (WsFlow.LogKind), never adds FG stock / accumulation, excluded from FG / yield.
- Mouse pointer "disappearing" on scanner PCs = Windows "Hide pointer while typing" (barcode keystrokes), not app CSS.
- Station PC accounts (สร้างเครื่องหน้างาน, MFG_STATION) = Nexus.Users Department 'STATION', Level 3, not master + Kanban.StationAccounts link: UserSession.IsStation turns every right off (UserLevel reads 3, IsMasterAdmin false) except หน้างาน; editors may touch STATION accounts only; never an operator id; no self password change. Delete = lock + unbind.
- นนท์ prefers ONE Manufacturing Dashboard (Kanban dashboard merged in as a section, TODAY SUMMARY at the bottom) over separate dashboards; problem reasons are managed in MASTER DATA › PROBLEM CHECK LIST (shared setup data lives in Master Data, Manufacturing only reads it; Kind NG / REPAIR / BREAK / CHANGEOVER, used reasons deactivate, never delete).

- WOF EDP plans: parts planned in EDP (current/future month, part customer = plan customer) join the plan on open; deleting such an item keeps a hidden row (ToMonth < FromMonth) so it is not re-added. Totals from EDP were already right - นนท์ only wanted the missing parts.
- PRODUCT STRUCTURE (BOM) = one BOM per part (Bom.Products) + ordered ROUTING steps (Kanban type, machine, steel, PART B, process, WIP/FG, condition, detail lines); "ROUTING" is the MES name นนท์ chose for "Setup BOM". Customer + PART A / PART NO / PART NAME pickers copy Kanban Management (SetKanban).
- Moving a file (`git mv`) shows as a rename (R): the .56 copy list must include renames (`--diff-filter=AMR`) or the deploy build fails with "Module not found" (happened 2026-12-06).

- นนท์'s split: Kanban Management = FLOW (where cards go); Zone & Workstation = points only; BOM ROUTING = process details, each step picks KANBAN TYPE -> an existing Kanban (Bom.Steps.KanbanID). PRODUCTION ORDER RELEASE puts cards on the step Kanbans (their flow + formula). Don't put flow/zone/station pickers in the BOM (tried and reverted 2026-12-07).
- Dapper SQL pieces: a `{x}` inside a plain `@"..."` (inside a ternary of a `$@` string) is NOT interpolated -> real-DB smoke every new query before release.

- Dapper `QueryFirstOrDefault<SomeRecord>` maps a positional record by SELECT column ORDER = constructor order; adding a record field means adding its column in the same position (broke BOM ROUTING once).
- "Packing" is the house word for Parts.PackSize in UI labels (not PACK SIZE / PER BOX).
- Capacity Excel (NEW CAPACITY, one sheet per machine): day header = row with 1..31, actual Stroke / Working hr / Man = rows 16 / 18 / 22 (PIPE ASSY: row 16 = hours, row 18 = pcs). Map sheets to MachineID explicitly, skip sheets with no machine (REWORK, FINAL CHECK…), never wipe a saved day with an Excel 0 day, keep saved Man when Excel Man is blank; script 142 is the template (backup table + re-check every day = SAME).
- Excel MIFC → system MIFC: rebuild with real symbols (not shape copies) via a temp vitest file in `pc/mifc/lib` that uses `createNode` / `createEdge` (like `template.ts`), positions = Excel PDF px × 2.6, one lead-time node per Excel zone column (process-line with stations), check totals = Excel day burst, check node overlaps, then add-only SQL (script 143). Export the sheet to PDF via Excel COM to see it.

- Stock icons / colours / types live only in `lib/stockIcons.ts` (+ backend `StoreController.StockTypes`, + `lib/menu.ts` STOCK_TYPES for the Master Data menu); WIP-family stocks (SUB/COAT/ZINC/OUTS) get the WIP icon by code, SHOW cards without a photo use `stockLineArt` line drawings. Icons = white PNG 96px on transparent (cut white strokes out of นนท์'s blue icons, drop the gloss highlight). StockCode renames (STORE-SUB) touch CIMS-shared permissions + SharePartsFrom + 50 files: approval sheet first.
- ERP .10 copies: helper reads `ConnectionStrings:Erp` (empty password is valid, pass `-P` and `< /dev/null` or sqlcmd waits on a prompt); Thai in SD05PDDS comes back as cp874 bytes, and FPDCODE can hold CR/LF dirty duplicates: count DISTINCT at the source and check UNICODE() in the dry run.
- A new stock of a new type (e.g. STORE-PIPE) gets its OWN settings and layout: นนท์ does not want it built from another type's stock (copying STORE-CPN read as "pipe = Component"). Only shared-part stocks are made by copying (STORE-COAT).
- STORE-SUB PD CODE: the TABLE column shows the real PartCode ("-"), PART B has its own column; only CARDS (SHOW / mobile) fall back to PART B (`codeOf`). Apply a "card" request to cards only.
- Store IMPORT MAX-MIN = ImportReview window (like PENTA) + wrong-stock guard (workbook property `NexusStock`, older files by `<CODE>_Template_Max-Min` name): a file from another stock asks "use for the current stock?" before the review. New store imports follow this, never a plain confirm dialog.

- MANAGE STOCK menus (StockModel.ManageMenuKeys): CoilOnly / GeneralOnly lists decide which group a key belongs to; NULL ManageMenus = DefaultCoilMenus (keep it equal on backend + StockEditor DEFAULT_COIL_MENUS). Moving a feature into MANAGE STOCK = put it in the default too, or users lose it.
- New scannable labels get their OWN BarcodeFormat with a MatchStart prefix (PK: / PB:) + fixed field count, never reuse StoreFG/WIP; scan keys must be space-free (skip the item instead of writing "_"). STORE-MAT is PentaPicking too: rules meant for PANTA must exclude it.

- On-screen-only dashboards: wrap the page in `<LiveReveal>` (components/motion/Reveal) -> cards unmount off screen (keep height, 260 px placeholder before first measure) and replay entrance; never make a shared kit export live by default (MFG imports the stock-intel kit). Card-local UI state (CHART/TABLE) must live outside the card or in a keyed store.

- Long dashboard lists: bar kit (stock-intel/IntelCharts) takes opt-in `max` = rows before inner scroll (same wrapper tree always, fade from-surface, role=region); นนท์ wants ~5 rows visible, compact ~40px rows, cards sized to content (grid items-start), popup/table headers = house DarkGray sticky TH.

- Whole PANTA master coils (not slit) keep the PANTA code in STORE-MAT: a part is "in STORE-MAT" only via Parts.IsShowInMaster (MAT is the IsMain stock, no PartStocks). Penta LabelName with grade digits glued to the size (20/20 1.6x) never matches by name -> clear it (re-run 155 after IMPORT PENTA).

- Importing an old app (e.g. CheckPallet PalletDB on .2): take only the columns นนท์ names, own schema + table in CHR-Nexus, read-only source via its own ConnectionStrings key (app must start without it), upsert-only sync (never delete), sync in background so pages never wait. นนท์ 2026-12-10: after the first copy the new system runs on CHR-Nexus only (no live link to .2; key left unset = no sync, SYNC hidden). Multi-Scanner sub-tools switch the page in place (?view=...) instead of opening a modal.

- Label / QR print modals: STYLE select next to FORMAT = PACKING (Pick List card family, `pk-card is-<kind>` + CH logo from `LOGOS`) or SYSTEM (server A4 QR sheet `ExportService.GenerateQrListPdf`, code only). `fitTexts` clears inline font-size on `.pk-v` -> size big values with a CSS class, not inline style.

- Every successful POST publishes a live topic (LivePublishMiddleware) -> the page's own reload can race the reply of the action that caused it. When a reload sends client state (modes), ignore replies sent with older state and update the ref before setState.

- Views that show a derived amount in QTY/STOCK (STORE-OUTS SENT/READY) must save edits from the real row; the API writes QTY only when QTY itself changed (a MAX edit once overwrote stock with the view amount).
- Thai-layout scanner input: convert with `thaiLayoutFixer` (whole raw text once a Thai char shows, incl. 2->'/' 3->'-'); per-change `toEnglish` lost digits 2/3.
- Live loaders that merge rows: do the merge / flashKeys OUTSIDE the setState updater (keep last data in a ref) - StrictMode runs updaters twice; a year/filter pick must drop slower replies for the old value.
- Pallet Control = one-page board (charts top, table grouped by customer, FREQ from Pallet.PalletMoves); Excel exports = SUMMARY sheet with per-group TOTAL + GRAND TOTAL, plus a detail sheet.
- Backup tables (`*_BakNNN`, `Bak_*`, `SyncBak.*`) come only from our fix scripts, never from the app. นนท์ wants them cleared once the fix is confirmed (script 166 dropped 100 on 2026-12-11): drop whole sets, check no module/FK refs first.

## Motion + smoothness (2026-12-11)
- House motion = MenuSelect `.ms-menu` (Multi-Scanner TYPE filter): clip-path unfold 0.45s `--ease-drop` + items glide up 26px staggered 60ms. Reuse it for page open / panels / lists, never a different curve.
- Long pages: focus reveal (in on scroll down, back on scroll up) + soft top/bottom edge fade; never let motion cost smoothness (no backdrop-blur on big areas, pause off-screen work).
- DB dictionary artifact (docs/db-dictionary, build.py): rebuild + republish on every DB change; backup script (BACKUP tab) before any data change. Inline generated JS that renders at load must sit after `hl` / helpers (TDZ crash = blank page).

## Live dashboards (OEE, 2026-12-13)
- "Realtime" for นนท์ = numbers move while the screen is open: count the OPEN segment (last completed row end -> now) in time KPIs; rates that need counts (P) use time only up to the last real count, so they never sink while waiting for data.
- Changed value = indigo flash (`.oee-flash`, ::after opacity) + tween from old value; never re-render or re-animate unchanged parts. Guard animated numbers against null (framer `animate(mv, null)` crashes the page).
- Popups inside animated cards: the card (Reveal/transform = own stacking context) gets `:hover/:focus-within { z-index }`, filter bars sit above all cards; hovered chart column `hover:z-20` so its tooltip is not under the next bar.
- Meaning colors: soft sky (good) / amber / rose - นนท์ dislikes dark green.
- Test motion in a FRONTED browser tab: background tabs freeze CSS/rAF animations (looks like a stuck fade).
- Feeding another system (e.g. OEE -> PP Capacity): export a file in that system's EXISTING import-template layout so its own IMPORT preview / rights / log do the write - never write across systems directly; add DETAIL + MAP sheets, leave a cell blank (not 0) when the source has no data so hand-entered values survive.
- System alerts to Admins = chat DM from "SYSTEM" with a [[TOKEN]] card button + toast (ChatFeed, only when from SYSTEM) + bell row; claim a dedupe row (unique key = kind|machine|REAL event start) before sending, delete the claim if nobody received it; release / health alerts only from the production process; skip machine alerts until the process has warmed up (in-memory state empty after restart = false alarms).

## Release
- feature/ branch → `merge --no-ff` → push → copy changed files to `//192.168.10.56/ProgramCHR/11. CHR Nexus` + `cmp` → handbook history row (Thai, newest first) → Thai test list. นนท์ runs deploy-pm2.cmd.
- Copy list = `git diff --name-only <last released>..HEAD` (backend + frontend + database), never a hand-picked list: a missed `.csproj` (new NuGet package, e.g. MySqlConnector) breaks deploy-pm2 on .56 with CS0246. When a release adds a package, build a copy of the .56 backend folder (no bin/obj/publish) before handing over, then delete that copy (it holds appsettings).
