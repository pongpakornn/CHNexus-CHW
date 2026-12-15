# PLAN - MCS (Material & Costing System)

Goal: move the 7 Excel MRP / costing report families into CHR-Nexus as system MCS - one sidebar menu per report, quantities driven by CHR-Nexus Forecast / Order / Delivery + stock, live (useLive), house style, EXCEL export in the user's layout, PDF print with paper choice, responsive.
Source files: `WorkMe\15. Costing Al Product\` (17 files). Formula details per cell: architect report (ANALYSIS, 2026-12-15).

## 1. What the files are (short)
| family | rows | requirement | order rule | today's inputs |
|---|---|---|---|---|
| COMPONENT PART | component (H-code) + FG children (qty/FG) | Σ FG forecast(m) x qty/FG; months 4-6 = avg of prev 3 | m1 = open PO due (+overdue) + received; m2 = open PO due; m3+ = CEILING(next req x k + req x k x StockDays/25 - remain, Lot) ; k = last month used/(delivery+FG+WIP) | Forecast Master, Material Used ledger (stock/used/rec), Price 2024, ERP GR + PO outstanding reports |
| STEEL COIL/SHEET | coil/sheet code + parts (blank kg/pc) | Σ FG forecast(m) x blank weight (kg) | receipts typed by planner | Forecast Master, Material Used (coil/slit/sheet kg), PRICE (ERP SR43SST), production WIP reports |
| STEEL PIPE | pipe spec x source (stick length) + parts (length) | Σ forecast x (OD-T) x T x len x 0.02466/1000 | receipts typed; USD x rate | same + sales FORECAST file (delivery) |
| STAINLESS | same as pipe, density 0.02491, stick 4000 | same | receipts typed; order sticks = CEILING(kg / kg-per-stick, 50) | same |
| SUBCONTRACT (งานจ้างทำ) | subcon part per FG (box qty) | FG forecast(m) | receive = CEILING(req + 3 days of next month - remain, box); send to supplier = CEILING(receive - WIP waiting + 3 days at supplier, box); 25 days/month | FORECAST REAM, Material Used งานจ้างทำ, stock@supplier/WIP/FG typed |
| FACTORY SUPPLIES (A3) | consumable + FG children (qty/part, lifetime) | Σ FG plan qty x qty/part / lifetime (3 months) | receipts typed | customer plan workbooks, counted stock |
| GENERAL SUPPLIES (A4) | consumable item | history only (last 4 months use) | next = remain - need + buy (need / buy typed); stock/week = avg/4 | typed |
Every family: remain(m+1) = remain(m) - use(m) + receive(m); value = qty x price; ESTIMATED sheet = Σ use value / Σ buy value per month (coil: by HR/CR/GA/EG/SUS x import/local, import x1.05 x1.03).
Variants: **New/main** = live linked workbook · **BL** = same sheet pasted as values (frozen plan of the month) · **Open PO** = BL + actual POs typed into Est.Rec. A3/A4 keep one sheet per month.
=> MCS view switch per report: **LIVE** (computed now) · **BASELINE** (frozen snapshot, read-only) · **OPEN PO** (LIVE with Est.Rec from real open POs + manual PO lines).

## Decisions (นนท์ 2026-12-15)
- Stock = CHR-Nexus stores only (STORE-PANTA, STORE-MAT and the other stores we already run), no ERP balance copy. Material list = the parts in those stores; usage per FG (qty/FG, blank kg, pipe length, lifetime) still has no source -> seeded from the Excel part lists via two-step import, editable in MCS.
- Price: Excel has no formula price - it pastes from a separate price file ("Price 2024 Component" col EZ, coil from SR43SST col 14, pipe USD x rate). MCS default = last PO price (ERP read-only copy), manual override per material.
- Views: LIVE / BASELINE / OPEN PO switch; ADMIN freezes BASELINE once per month (overwrite = ADMIN only).

## Slice 2 v2 (นนท์ 2026-12-15, after seeing slice 1) - replaces slices 2-3 order
นนท์: no landing cards - every report is a SIDEBAR item; DASHBOARD = interactive charts of purchasing cost + a "ต้องสั่ง / ควรเตรียมสั่ง" recommendation list; reports = Workload-style table (pp/capacity/workload WlGrid); users say some data comes from ERP .10 and USD prices -> first goal: numbers that MATCH the users' Excel so they can compare; few typed fields, the rest pulled + computed.
- Stock source per family = setting `StockSource_<FAM>` ERP | NEXUS (default ERP where CHR-Nexus stores are not live, so numbers match Excel); label the source on screen.
- ERP .10 read-only copy (script 169): PO lines (open qty, price, currency, due), receipts, prices (std / last PO, USD), balances. SELECT only through ErpReadOnly; background sync + ADMIN "SYNC ERP" button; never write ERP.
- Sidebar: DASHBOARD · COMPONENT PART · STEEL COIL / SHEET · STEEL PIPE · STAINLESS · SUBCONTRACT · FACTORY SUPPLIES (A3) · GENERAL SUPPLIES (A4) · MATERIALS & PART LIST.
- API contract (both agents use exactly this, camelCase JSON):
  - `GET api/mcs/report/{family}?from=yyyy-MM&months=1..12` (McsView) -> `{ family, from, months:["yyyy-MM"], asOf, stockSource:"ERP"|"NEXUS", rows:[{ id, code, name, spec, unit, priceThb, priceUsd, priceSource:"MANUAL"|"PO"|"STD"|null, stock, lot, openPo, status:"SHORT"|"ORDER"|"OK"|"NODATA", orderBy:"yyyy-MM-dd"|null, note, cells:[{ month, need, receive, remain, order, value }], fgs:[{ fgPartId, fgCode, fgName, factor, qty:[number per month] }] }], totals:[{ month, needValue, receiveValue, orderValue }], coverage:[Thai string] }`
  - `GET api/mcs/dashboard?from=&months=` (McsView) -> `{ asOf, lastSync, kpis:{ materials, short, toOrder, orderValue, openPoValue }, families:[{ family, materials, short, toOrder, needValue, orderValue }], byMonth:[{ month, family, needValue, receiveValue, orderValue }], recommend:[{ family, id, code, name, unit, stock, remain, orderQty, orderValue, orderBy, status, reason }], coverage:[Thai string] }` (recommend sorted by orderBy, max 100)
  - `POST api/mcs/erp/sync` (McsAdmin, logged) -> `{ syncedAt, poLines, prices, balances }`
- status: SHORT = remain < 0 within the horizon; ORDER = an order qty is suggested (remain below stock-days cover); OK; NODATA = no FG usage / no forecast. `orderBy` = first month with order > 0 minus lead days (default 1st of that month).
- Later (slice 3): BASELINE / OPEN PO switch, EXCEL in the users' layout, PRINT A3/A4, typed receipts / counts.

## 2. Inputs -> source
| input | source | status |
|---|---|---|
| FG forecast / order / delivery per month | Nexus.ForecastOrderImports (PART A x month) | OK for 2026; **2027 not imported yet** (rolling 6 months needs next-year FORECAST file via FORECAST FILE import) |
| FG list per material (qty/FG, blank kg, pipe length, lifetime) | **none** (Bom.Products 1 row, Steps 0) | NEW MCS.MaterialUses, seeded once from the Excel part lists (IMPORT, two-step review) |
| material master (spec, OD/T, stick length, lot, box, supplier, category HR/CR…, import/local, stock days, storage) | Nexus.Parts has code/name/unit only | NEW MCS.Materials (PartID -> Nexus.Parts) seeded from Excel |
| price | ERP SD05PDDS.FSTDPRICE / last PO price UD12POR2.FUP / unit cost SD24STRG.FUC | read-only copy into MCS.ErpPrices; manual override in MCS.Materials |
| stock now | CHR-Nexus: Coils (STORE-MAT/PANTA kg), PartStocks (STORE-CONS ok; STORE-CPN/PIPE mostly 0) · ERP balance (SD24STRG FQEOH) | per-family source setting; **gap** until stores are live |
| received / used last months | ERP SD24STRG / SD22FDLY movements (receipt by FPONO, issue) | read-only copy into MCS.ErpMoves (monthly) |
| open PO (Outstanding) | ERP UD12POR1/UD12POR2 - received (SD24STRG by FPONO); SD26POBK is empty | read-only copy into MCS.ErpPoLines |
| FG / WIP / NG per part (actual %) | STORE-FG / STORE-WIP PartStocks, Kanban | partial; WIP-by-stage of coil (รอชุบ, รอเชื่อม…) **no source** -> left out (show "-") |
| production plan qty (A3) | Production Plan / EDP plan per part | check PP tables in slice 7; fallback = forecast |
| stock@supplier, WIP รอประกอบ (subcon) | STORE-OUTS (COATING group) partially | typed in MCS until OUTS is live |
| exchange rate, VAT 1.05, admission 1.03, working days 25, stock days 20, 3-day buffer | typed in sheets | MCS.Settings |

## 3. DB (scripts from 168, CHR-Nexus guard, Main + Local, dry-run first, add-only)
- `168_Mcs_Base.sql` (+rollback): schema MCS ·
  - MCS.Materials (MaterialID PK, Family CHECK IN ('CPN','COIL','PIPE','SUS','SUBCON','FSUP','GSUP'), PartID NULL FK Nexus.Parts, MaterialCode, MaterialName, Spec, OD, ID, T, WidthMm, StickLengthMm, KgPerStick, Category (HR/CR/GA/EG/SUS), Origin (IMPORT/LOCAL), SupplierCode, PriceTHB, PriceUSD, LotSize, BoxQty, MinLotKg, StockDays, StorageMonths, LeadDays, GroupName, SortNo, Remark, IsActive, CreatedBy, CreatedDate, UpdatedBy, UpdatedDate)
  - MCS.MaterialUses (UseID PK, MaterialID FK, FgPartA, CustomerLabel, FgPartNo, QtyPerFg, BlankKg, PartLengthMm, LifeTime, SortNo, IsActive, audit)
  - MCS.Receipts (ReceiptID PK, MaterialID FK, MonthRef date, Qty, Kind CHECK IN ('PLAN','PO'), PoNo, Remark, audit) - typed Est.Rec / Open PO lines
  - MCS.Counts (MaterialID, MonthRef, Kind CHECK IN ('STOCK','SUPPLIER','WIPWAIT','WIPDONE','FG','NEED','BUY'), Qty, audit) - hand-entered numbers the sheets type today
  - MCS.Snapshots (SnapshotID PK, Family, PlanMonth, Kind 'BASELINE', PayloadJson nvarchar(max), CreatedBy, CreatedDate) - frozen grid, read-only
  - MCS.Settings (SettingKey PK, Value, UpdatedBy, UpdatedDate)
- `169_Mcs_Erp_Copy.sql` (+rollback): MCS.ErpPoLines (PoNo, ItemNo, PdCode, PoDate, DueDate, SupplierCode, Qty, ReceivedQty, UnitPrice, Currency, ExRate, SyncedAt) · MCS.ErpMoves (PdCode, MonthRef, RecQty, IssueQty, EndQty, AvgCost, SyncedAt) · MCS.ErpPrices (PdCode, StdPrice, LastPoPrice, LeadDays, SyncedAt). Filled by a background upsert sync (SELECT on ERP .10 only, ErpReadOnly guard).
- Each script: Thai header (what นนท์ asked / what / reuse), scripts.json entry, desc/*.json Thai column notes, meta refresh -> build.py -> republish DB artifact.

## 4. API (backend `Controllers/Mcs`, `Services/Mcs`, right enforced per action, every write logged)
- `GET  /api/mcs/{family}?month=yyyy-MM&view=live|baseline|openpo` -> rows (material + children + month cells + totals)
- `GET  /api/mcs/estimated?month=` -> Σ use / buy value per family x month (+ coil category x origin)
- `GET  /api/mcs/{family}/export?…` -> .xlsx (ClosedXML, same column layout / headers / print setup as the user's file)
- `POST /api/mcs/receipts`, `/api/mcs/counts` (typed Est.Rec / PO / counts) · `POST /api/mcs/{family}/baseline` (freeze)
- `GET/POST /api/mcs/materials`, `/api/mcs/uses` + `/api/mcs/import` (preview -> apply, ImportReview) · `POST /api/mcs/erp/sync` (admin)
- Engine: `Services/Mcs/McsEngine.cs` pure functions per family (input records -> month cells), xUnit tests in CHR.Nexus.Api.Tests with numbers copied from the Excel rows (e.g. CPN H222-00004 AP4, SUS row 4 AP4, subcon row 5 AV5).

## 5. Realtime
Area `/api/mcs/*` already publishes topic `mcs` (LivePublishMiddleware). Pages: `useLive(["mcs","forecast","store"], reload)`; ERP sync publishes `mcs` after each run. Merge with `lib/liveRows` (mergeByKey, flashKeys), memo rows, `initial={false}`, no scroll jump.

## 6. Export / print
- EXCEL: `ActionMenu` EXPORT item like Part Information (`master/product/InventoryPage.tsx` ActionMenu "EXCEL · QR") / Logistics `DeliveryList.tsx` ("EXPORT EXCEL", `download()` from lib/api); server builds the user's layout (title rows 1-3, month groups, freeze panes, print titles, A3 landscape page setup).
- PDF: PRINT item opens paper choice **A3 landscape (default) / A4 landscape / A4 portrait**, injects `@page { size: … }` like `cims/pick-list/PickListPage.tsx:476`, `@media print` table CSS like `pc/wof/wof.css`, then `window.print()` (save as PDF). Repeat header rows on each page (thead).

## 7. Permissions + launcher
- SystemIDs `McsView` (open all reports), `McsEdit` (type receipts / counts, freeze BASELINE), `McsAdmin` (materials, part lists, import, settings, ERP sync): UserAdminService (list + group "MCS"), UserSession (CanViewMcs/CanEditMcs/CanAdminMcs), MeDto (`can.mcs`, `can.mcsEdit`, `can.mcsAdmin`), PermissionModal group MCS.
- `lib/menu.ts`: SystemDef MCS (key "mcs", label "MCS", sub "Material & Costing System", art mcs.webp, color #0369a1) + SystemKey "mcs"; Shell.tsx brand "MCS".
- SystemsPage: remove `mcs` from SOON; GROUPS core = ["cims","pp","edp","mfg","oee","dms","logistics","mcs"] (tps keeps pc-workspace, newmodel, chem).
- Sidebar (one entry per page): OVERVIEW (landing cards + ESTIMATED summary) · REPORTS: COMPONENT PART · STEEL COIL / SHEET · STEEL PIPE · STAINLESS PIPE · SUBCONTRACT · FACTORY SUPPLIES (A3) · GENERAL SUPPLIES (A4) · SETUP: MATERIALS & PART LIST · SETTINGS. Component Part page has tabs REQUIREMENT / DELIVERY CHECK / RECEIVED / OUTSTANDING.

## 8. Slices (each shippable, in order)
1. **Foundation** - 168 script, SystemIDs, menu + launcher (CORE, no ON PLAN), landing, MATERIALS & PART LIST page + Excel IMPORT seeding from the 7 files. Roles: architect(done) · backend · frontend · designer (landing/table look) · reviewer+security (permissions) · docs (DB artifact).
2. **ERP copy** - 169 script + background sync (PO lines, moves, prices), sync status card. backend · security (read-only guard) · reviewer · docs.
3. **COMPONENT PART** - engine + tests, grid page (LIVE/BASELINE/OPEN PO), receipts/counts entry, delivery check / received / outstanding tabs, EXCEL + PRINT. backend · frontend · tester · reviewer.
4. **STEEL COIL / SHEET** + its ESTIMATED by category. backend · frontend · tester.
5. **STEEL PIPE + STAINLESS** (one engine, density / stick / 50-stick rounding params). backend · frontend · tester.
6. **SUBCONTRACT** (box rounding, 3-day buffers, send-to-supplier). backend · frontend · tester.
7. **FACTORY SUPPLIES (A3) + GENERAL SUPPLIES (A4)** (lifetime use; history-based list; monthly BASELINE = old monthly sheets). backend · frontend · tester.
8. **ESTIMATED overview** dashboard (all families, charts via IntelCharts, compare LIVE vs BASELINE) + release polish. frontend · designer · reviewer · docs.

## 9. Gaps / risks
- No BOM data -> part lists live in MCS.MaterialUses (import from Excel once, then maintained in MCS). Later can be fed from Bom when BOM is filled.
- Forecast only to 2026-12: 6-month horizon needs the 2027 FORECAST file imported (same FORECAST FILE flow).
- Stock source: STORE-CPN / STORE-PIPE are not live (0 qty) -> use ERP balance copy until the stores scan.
- WIP by stage (coil cols DH..EA), customer plan workbooks (A3) and stock@supplier have no CHR-Nexus source -> typed counts or left out ("-"), never faked.
- Excel bugs not copied: CPN BU (amount uses Remain), BZ broken IF, coil Estimated hand-picked row refs (replaced by Category x Origin fields), hard-coded overrides (AF10 `*0.485`, AL7 `=AF7`).

## 10. คำถามถึงนนท์
1. "A3" / "A4" ในชื่อไฟล์วัสดุสิ้นเปลืองหมายถึงอะไร (ทั้งสองไฟล์ตั้งกระดาษ A4) - เป็นรหัสหมวด / แผนก หรือขนาดกระดาษ? จะตั้งชื่อเมนูว่า FACTORY SUPPLIES / GENERAL SUPPLIES ได้ไหม
2. STOCK ตั้งต้นของแต่ละรายงานให้ใช้จากไหน: ยอดคงเหลือ ERP (.10) / คลังใน CHR-Nexus (STORE-MAT coil, STORE-CONS) / หรือยอดนับสิ้นเดือนที่คีย์เอง? (STORE-CPN, STORE-PIPE ตอนนี้ยังเป็น 0)
3. ราคา: ใช้ราคามาตรฐาน ERP (FSTDPRICE), ราคา PO ล่าสุด หรือราคาที่คีย์เองใน MCS? คอยล์ตอนนี้ใช้ต้นทุนจากรายงาน SR43SST
4. BASELINE: ใครเป็นคนกด "FREEZE" และทำวันไหนของเดือน; แก้ BASELINE ได้หรือไม่ (เสนอ: แก้ไม่ได้ สร้างใหม่ทับได้โดย McsEdit พร้อม log)
5. Forecast ปี 2027 จะนำเข้าเมื่อไร (ไฟล์ FORECAST '27) - ระหว่างนี้เดือนที่ไม่มี forecast ให้ใช้ค่าเฉลี่ย 3 เดือนก่อนแบบ Component Part ได้ไหม
6. ช่องที่เป็นค่าคงที่: Stock days 20, 25 วันทำงาน, buffer 3 วัน (งานจ้างทำ), ปัดหลอด 50 (Stainless), ภาษี 1.05 / 1.03, อัตราแลกเปลี่ยน 35.5 / 33 - ตั้งค่ารวมทั้งระบบ หรือแยกต่อรายการ?
7. คอลัมน์ WIP แยกตามขั้นตอน (รอชุบ / รอเชื่อม / รอ SPOT NUT ...) ในรายงานคอยล์ และ Stock@Supplier ของงานจ้างทำ ตอนนี้ไม่มีแหล่งข้อมูลใน CHR-Nexus - ให้คีย์เอง หรือเอาออกก่อน?
8. สิทธิ์: แบ่งเป็น VIEW / EDIT (คีย์ PO, นับสต๊อก, freeze) / ADMIN (Material, Part list, นำเข้า) พอไหม หรือต้องแยกตามรายงาน (เช่น ฝ่ายจัดซื้อเห็นเฉพาะบางรายงาน)?
9. ช่อง BO (0.98 / 1) ใน Component Part และ BL "STD Stock" (0.3-1) คืออะไร ต้องคำนวณอะไรต่อหรือแค่แสดง?
