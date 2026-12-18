# CHR-Nexus DB naming audit (2026-12-18, read-only)

Method: SELECT-only on sys.* (Main `CHR-Nexus` @ .56, Local `CHR-NEXUS` SQLEXPRESS) + grep of `backend/**/*.cs` for `Schema.Table`. No DDL/DML run. Secrets not printed.
Limits: CIMS WPF source and RPA (WinActor) flows were NOT inspected; Main `msdb` jobs returned 0 rows (permission unknown). "Code sites" = literal `Schema.Table` hits in backend/*.cs only (not frontend, not dynamic SQL, not `CIMS.*`/`Core.*` synonym use: only 0 table hits, 44 hits are unrelated C# classes).

## 0. Totals (Main)
| | Tables |
|---|---|
| All base tables | 195 (155 real + 40 `Bak_*`, 39 in system schemas + 1 in dbo) |
| Already OK (own schema, PascalCase plural, PascalCase cols) | 79 |
| Own schema OK, but table name singular | 4 (SignFlow, PointState, StationState, WorkloadRef) |
| Own schema OK, table OK, columns UPPER_SNAKE | 9 (EDP, 74 columns) |
| In catch-all schema `Nexus` (wrong schema, name OK) | 63 (6 of them also singular) |
| dbo | 1, only a `Bak_` table (no real table in dbo) |
| `Bak_*` temp backups | 40 (CLAUDE.md: drop after fix confirmed; needs approval) |
| Risk: SHARED-CIMS / EXTERNAL-UNKNOWN / SAFE (the 63 Nexus tables) | 32 / 11 / 20 |

(79 = 92 non-Nexus real tables - 4 singular - 9 EDP; EDP tables counted once in the 9.)
Non-Nexus 92 real tables are all SAFE (repo-created, no external reader found).

## 1. Tables per schema (Main)
| Schema | # | Tables (rows) |
|---|---|---|
| Nexus | 63 | catch-all, see section 2 |
| Kanban | 19 | AccClears, CardMoves, CardStepPcs, Cards, FlowSteps, Formulas, KanbanTypes, Kanbans, OrderSteps, Orders, PointState, ProblemReasons(209), Receipts, Rules, Scans, StationAccounts, StationSessions, StationState, WorkLogs |
| Master | 17 | CompanyBreaks, CompanyShifts, Customers(210), LineSideStores, Machines(1073), ModelItems, Molds, ProductionZones, Suppliers, SystemPins, Workstations, ZoneAreas, ZoneFlowPoints, ZoneFlows, ZoneMachines(175), ZoneModels, ZonePoints |
| EDP | 12 | AlertSettings, AlertVoices, PartStocks, PlanCards(6325), PlanDailySkips, PlanEditLogs, PlanHeaders, PlanTemplateCards, PlanTemplates, PlanTimeFixLogs, Rounds, ShiftOperators |
| ProductionPlan | 12 | DailyActuals(17320), MachineParts, Machines(111), MonthPlans, PcsOverrides, ProdOrderKanbans, ProdOrders, Settings, ShiftHours, WorkloadHeads, WorkloadNotes, WorkloadRef |
| MCS | 7 | ErpBalances, ErpMoves(4186), ErpPoLines, ErpPrices, MaterialUses, Materials, Settings (0 backend refs: only scripts 168/169 + db-dictionary) |
| PC | 7 | Flows, WoApprovals, WoCells, WoEditors, WoItems, WoMonths, WoPlans |
| ChemControl | 6 | Actions, Parameters, Readings, Sheets, SignFlow, Signs |
| LG | 4 | DsCells, DsFiles, DsItems, DsRows |
| Bom | 3 | Products, StepLines, Steps |
| Mifc | 3 | ChartHistories, Charts, Tools |
| Pallet | 2 | PalletMoves, Pallets |
| dbo | 0 real | (only Bak_ForecastOrderImports_20261215) |
| Synonyms | 73 | `CIMS.*` (63: tables, 7 views, procs, 1 fn) and `Core.*` (10 tables) all point at `Nexus.*` (script 25_System_Schemas.sql). Real tables NOT yet moved. No `OEE`/`Core`/`CIMS` real tables. |

Local vs Main: Local 199 tables = Main + 4 `Master.Bak_*_20261217` (ProductionZones, ZoneAreas, ZoneMachines, ZoneModels). Same schemas, 73 synonyms, same views/procs/triggers. Local has 4 SQL Agent jobs (Purge Logs -> `audit.sp_Purge_OldLogs`, Backup Full/Log, Index&Stats -> `dbo.sp_Maint_IndexAndStats`): none name a table, but the `audit` schema and those two procs are not in Main's sys.objects (Main-side maintenance unknown).

Other database (not CHR-Nexus): `CHR-OEE` (OeeDest) has 27 `dbo.snake_case` tables (status_data 1.45M rows, actual_hr_data, shift_oee_data, op_data, ... all lowercase columns, 595 columns) + `OEE.Notices` + `dbo.SyncState`. นนท์ wants OEE under CHR-Nexus: that is a NEW copy into `OEE.*` (e.g. OEE.StatusData), not a rename; CHR-OEE stays untouched. Only existing Nexus-side OEE table: `Nexus.OeeAlertSettings` -> `OEE.AlertSettings`.

## 2. Rule breakers and proposed names
Rule hit = wrong schema (everything in `Nexus`), singular, UPPER_SNAKE columns. No hyphens, no Thai, no snake_case in CHR-Nexus real tables (only inside CHR-OEE). Risk: SC = SHARED-CIMS, UK = EXTERNAL-UNKNOWN, S = SAFE. Sites = backend `Schema.Table` hits.

### 2a. Nexus -> Core (13 tables, 252 sites; common to all systems)
| Now | Proposed | Risk | Sites | Cols |
|---|---|---|---|---|
| Nexus.Users | Core.Users | SC (CIMS shares; plain-text pwd; used by vw_PRReady, 3 procs, 2 triggers) | 110 | ok |
| Nexus.Permissions | Core.Permissions | SC (2 procs + trigger) | 24 | ok |
| Nexus.SystemLogs | Core.SystemLogs | SC (3 procs, 2 triggers incl. Rolling3Months) | 15 | ok |
| Nexus.UserSettings | Core.UserSettings | SC | 11 | ok |
| Nexus.AdminContacts | Core.AdminContacts | SC | 7 | ok |
| Nexus.BugLogs, ChatMessages(17), ChatReactions, SupportMessages(14), SupportThreads(11), UserOrgOptions(10), DepartmentUsers(9), EmployeeCards(9) | Core.<same> | S (DepartmentUsers read by trigger AutoPR -> treat SC) | 8/17/7/14/11/10/9/9 | ok |

### 2b. Nexus -> CIMS (46 tables)
| Group | Tables | Proposed | Risk | Sites |
|---|---|---|---|---|
| Stock core | Parts(264), PartStocks(88), Stocks(110), Coils(95), CoilMoves(28), ScanTransactions(46), ScanAdjustments, ScanDepartments, ScanRpaLayouts, StockTransfers, StockDeleteLogs, StockImports, StockBarcodeFormats, BarcodeFormats, UserScanStocks, UserScanDisplays, DeductMisses, PickListPrintLogs, ProductControlSettings | CIMS.<same> | SC (21 of 22 in this group; created before repo scripts = original CIMS). Views/procs/triggers bind Parts, PartStocks, Stocks, Coils, ScanTransactions, StockTransfers, SystemLogs | 777 total for 22 incl. below |
| (same group) | CoilManageLog -> CIMS.CoilManageLogs; ScanQrRunning -> CIMS.ScanQrCounters (suggest); PartDocuments | CIMS.<new> | UK (CIMS QR suffix script 17) / S | 6 / 4 / 6 |
| PR | PRHeaders(21), PRDetails(13), PRLookups(4) | CIMS.<same> | SC + UK (trigger AutoPR writes them, `vw_PRReady`, `sp_GetPRList`; RPA PR flow likely reads) | 38 |
| Custom fields | PartFieldDefs, PartFieldOptions, PartFieldTypes, PartFieldUnits, PartFieldValues | CIMS.<same> | UK (used by `sp_GetPartForQR`, `EDP.vw_Parts`) | 65 |
| Layout | LayoutLocations, LayoutSettings, LayoutTypes | CIMS.<same> (or Store.*) | S | 25 |
| Min/Max | MinReports, MinWatch -> MinWatches, MinWatchDays, MinReportStocks, MinReportSettings, MinReportDisplay -> MinReportDisplays, MinReportFlow -> MinReportFlows, MinReportSigns, MinReportReasons, MinReasonGroups, MaxMinFormulas, MaxMinPartConfigs, MaxMinStockSettings | CIMS.<same> | MaxMin* = SC (feed `sp_MaxMin_Calculate`); MinReports/MinWatch/MinReportStocks/Settings = UK (backend `Services/Cims` reads them); rest S | 95 |
| Forecast | ForecastOrderImports(16), ForecastSummary -> ForecastSummaries, CustomerWorkdays(14) | CIMS.* (or Forecast.*) | SC (`vw_DashboardBarChart/PieChart`, `sp_MaxMin_Calculate`, import by external file/RPA?) | 37 |
| OEE | OeeAlertSettings -> OEE.AlertSettings | OEE.AlertSettings | S | 5 |

Nexus risk tally: SC 32 (AdminContacts, BarcodeFormats, CoilMoves, Coils, CustomerWorkdays, DeductMisses, ForecastOrderImports, MaxMinFormulas, MaxMinPartConfigs, MaxMinStockSettings, PRDetails, PRHeaders, PRLookups, PartStocks, Parts, Permissions, PickListPrintLogs, ProductControlSettings, ScanAdjustments, ScanDepartments, ScanRpaLayouts, ScanTransactions, StockBarcodeFormats, StockDeleteLogs, StockImports, StockTransfers, Stocks, SystemLogs, UserScanDisplays, UserScanStocks, UserSettings, Users) = tables with no CREATE script in this repo (original CIMS). UK 11 (CoilManageLog, MinReportSettings, MinReportStocks, MinReports, MinWatch, PartField x5, ScanQrRunning). S 20 (rest).

### 2c. Singular names in already-right schemas
| Now | Proposed | Risk | Sites |
|---|---|---|---|
| Kanban.PointState | Kanban.PointStates | S | 14 |
| Kanban.StationState | Kanban.StationStates | S | 1 |
| ChemControl.SignFlow | ChemControl.SignFlows | S | 6 |
| ProductionPlan.WorkloadRef | ProductionPlan.WorkloadRefs | S | 8 |

### 2d. EDP columns UPPER_SNAKE (table names fine, 74 columns)
PlanCards 19 (ACCUM_DIFF_MIN, CUR_STD_TIME_HG, HG_ACT, HG_PLAN, IS_DONE, IS_PROBLEM...), PlanEditLogs 13 (EDIT_BY, EDIT_DATE, LOG_ID, NEW_CUST...), PlanTimeFixLogs 11 (BATCH_ID, FIX_BY, FIXED_AT...), PlanTemplateCards 9, PlanTemplates 7, PlanHeaders 4 (PLH_ID, PLH_DATE, CREATE_AT, CREATE_BY), PlanDailySkips 4, ShiftOperators 4, Rounds 3. Risk: S per repo (132 table sites + `EDP.vw_PlanCards` view reads PlanCards+Rounds). UK: legacy EDP WPF may still read these names (EDP moved into Nexus per CLAUDE.md, WPF status not checked). Frontend JSON likely mirrors these names: column rename = API contract change too.

All other schemas: 0 non-PascalCase columns (regex check on sys.columns).

### 2e. Other
- `dbo.Bak_ForecastOrderImports_20261215` + 39 `Bak_*` in Kanban(16)/Master(20)/Bom(2)/ProductionPlan(1): delete = approval sheet.
- Name clash to watch: `Master.Machines`(1073) vs `ProductionPlan.Machines`(111); `EDP.PartStocks` vs `Nexus.PartStocks`. Different schemas, OK, but keep distinct in code.
- Views/procs use lowercase prefixes `vw_`, `sp_`, `fn_`, `trg_` (house-fine; only Nexus schema holds them).

## 3. Who touches the tables outside this repo
Evidence found (sys.sql_expression_dependencies / sys.sql_modules): 10 views (8 Nexus + 2 EDP), 8 procs + 1 fn, 6 triggers, 88 FKs, all in the same DB. Views/procs/triggers auto-follow `ALTER SCHEMA ... TRANSFER` only for stored object bindings by id; text of procs/views with 2-part names breaks on a moved table unless a synonym keeps the old name (synonym resolves it).
Known external consumers (from script 25 header + memory): CIMS WPF (uses `Nexus.*` names, incl. Users, Parts, Stocks, ScanTransactions, PR*, views, SPs), WinActor RPA (PR / scan layouts), StorePC read-only side (`vw_StorePcLive`). Not verifiable from here; treat the 32 SC + 11 UK as "CIMS may reference by 2-part name or by view/SP".
Nothing found in SQL Agent (Local) or synonyms that points outside the DB. No linked-server (4-part) refs in sys_expression_dependencies.

## 4. Code sizing (backend/*.cs literal hits)
Nexus.* 1294 of 2283 total real-table sites (all schemas). Core 252, CIMS.Stock 777, PR 38, Fields 65, Layout 25, MinMax 95, Forecast 37, OEE 5. Singular fixes 29. EDP column rename: 132 table sites + SQL strings with UPPER_SNAKE aliases + frontend types (not counted). Heaviest: Nexus.Parts 264, Users 110, Stocks 110, Coils 95, PartStocks 88.

## 5. Suggested approach
1. Do NOT rename in place. Use `ALTER SCHEMA X TRANSFER Nexus.T` (keeps data, FKs, indexes, permissions) then `CREATE SYNONYM Nexus.T FOR X.T` so CIMS WPF / RPA / procs keep working. First drop the existing `CIMS.T`/`Core.T` synonym of the same name (they would collide).
2. Slice order, each slice = numbered script + rollback + dry-run on Main and Local + backup `Bak_` first: (a) S tables: OEE.AlertSettings, CIMS Layout, Core chat/support/BugLogs/UserOrgOptions/EmployeeCards; (b) singular renames (4 + 6) with `sp_rename` + old-name synonym; (c) UK tables after checking CIMS WPF / RPA source; (d) SC tables last, or leave as synonym-only.
3. SHARED-CIMS tables (Users, Parts, Stocks, ScanTransactions...): keep real name in `Nexus` until CIMS is migrated; only add `Core.`/`CIMS.` synonyms (already done). Code in this repo may already call the `CIMS.`/`Core.` names so new code is consistent without touching the table.
4. Backend: replace `Nexus.X` by the new name per Service folder in the same slice (Scanner/Stock/Store/Products carry most of the 777 CIMS.Stock sites); keep the old-name synonym one release, then drop it after CIMS stops using it.
5. EDP columns: add new PascalCase columns via computed/alias view or do a coordinated rename with API + frontend + `vw_PlanCards`; needs a separate approval sheet (changes what users see/enter).
6. New systems (OEE copy of CHR-OEE, MCS) get `OEE.*` / `MCS.*` PascalCase from the start; map snake_case -> PascalCase in the copy (`status_data` -> `OEE.StatusData`, columns `INDEX_NO` -> `IndexNo`).
7. Drop the 40 `Bak_*` only with approval once each fix is confirmed; verify Main job list on .56 (SQL Agent) before any rename.
8. Update docs/db-dictionary (desc/*.json, meta.sql, build.py) and scripts.json on every slice, and republish the DB artifact.

## Decisions by นนท์ (2026-12-18)
- OEE: schema `OEE.*` (e.g. OEE.StatusData), PascalCase columns. CHR-OEE kept, not dropped. -> PLAN-oee-into-nexus.md
- CIMS tables (Nexus.* used by CIMS WPF): ON HOLD, do not move or rename until นนท์ says which systems.
- EDP UPPER_SNAKE columns: ON HOLD, keep as is so EDP keeps working.
- Other renames (20 SAFE Nexus tables, 4 singular names): ON HOLD with CIMS, wait for นนท์.
- 40 Bak_ tables: dropped (script 185, Main + Local). 4 Local-only Master.Bak_*_20261217 kept.
