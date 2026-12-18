# PLAN: OEE data store into CHR-Nexus (CHR-OEE kept as a frozen archive)

## Goal
นนท์ (2026-12-18): move the OEE mirror from the separate DB `CHR-OEE` into the main `CHR-Nexus` DB, schema `OEE`,
CHR-Nexus naming (PascalCase plural tables, PascalCase columns), then DROP `CHR-OEE` "because it works now".
**Changed by นนท์ 2026-12-18 (later):** do NOT drop CHR-OEE - keep it as it is. Realtime data goes ONLY to CHR-Nexus after cutover (the poller stops writing CHR-OEE; CHR-OEE stays as the frozen copy up to cutover). Slice 7 and approvals #2/#3 are cancelled. Approval #1 (cutover) = given ("อยากให้ข้อมูลอัพเดท Real-time ที่ CHR-Nexus ก้อนเดียว"). Still open: schema name (OEE.* recommended, นนท์ wrote "Manufacturing.OEE-Dashboard" as an example) and the 17.8 GB log on Main (log backup vs SIMPLE).
Zero OEE downtime beyond one normal API restart. Screens and numbers must not change.

## In scope
- New schema `OEE` in CHR-Nexus: 26 mirror tables + `OEE.SyncStates` + `OEE.Notices` + `OEE.ColumnMaps` (Main + Local).
- One-time history copy `[CHR-OEE].dbo.*` -> `[CHR-Nexus].OEE.*` (same SQL Server .56).
- Poller (`OeeSyncService.cs`) writes to OEE.* via the map table; readers (`OeeAnalyticsService*.cs`, `OeeAlertService.cs`, `OeeController.cs:27`) read OEE.* on ConnectionStrings:Main.
- Remove `ConnectionStrings:OeeDest` use from the API. CHR-OEE stays (no drop).
- DB dictionary + script library + handbook history + skill/memory update.

## Out of scope (do NOT build)
- No change to FiSMaC MySQL (.158) - stays read-only SELECT. No new screens, no UI change, no new analytics.
- No compatibility views with the old dbo names (only ~25 SQL sites read OEE, see below; a direct rewrite is smaller than views + their later removal).
- No semantic remodel (no splitting/normalising FiSMaC tables, no new FKs). Same rows, same types, new names only.
- No change to `Nexus.OeeAlertSettings` (already in Main, `170_Oee_Alert_Settings.sql:16`).

## Facts checked
- Mirror DDL: `database/oee/01_CHR-OEE_schema.sql` (26 tables, PK only, + `SyncedAt` default SYSUTCDATETIME, + dbo.SyncState :752).
- Poller reads dest columns from INFORMATION_SCHEMA by table name and uses the SAME names to SELECT from MySQL (`OeeSyncService.cs:242`, `:235`, `:230`); keys hard-coded `INDEX_NO` / `Index` (`:81`, `:85`, `:137`, `:159`, `:166`).
- Readers hit 13 tables in ~25 SQL sites: `OeeAnalyticsService.cs:190-485`, `.PpActual.cs:59,62`, `.StatusExport.cs:37-49`, `.Wo.cs:40` (+ `dbo.SyncState` at `:485`). `image_map` has no reader.
- OEE.Notices: `database/oee/02_OEE_Notices.sql:24-37` + Kind 'CT' (`03_OEE_Notices_CT.sql:25`). Script guard `DB_NAME() <> 'CHR-OEE'`.
- Next free script no. = 186 (185 = drop Bak_ tables) (`database/nexus/184_Widen_Main_Aisle.sql` is last).

## Naming map
Table names (source MySQL/dbo -> OEE.*):
| source | target | source | target |
|---|---|---|---|
| status_data | MachineStatuses | jb_data | JobRecords |
| status_data_temp | MachineStatusTemps | lt_data | LotRecords |
| actual_hr_data | HourlyActuals | nc_data | NcRecords |
| shift_oee_all_data | ShiftJobResults | hold_data | HoldRecords |
| shift_oee_data | ShiftResults | unc_data | UncRecords |
| stop_by_day_data | DailyStops | bk_data | Breaks |
| ng_data | NgRecords | sys_client | Clients |
| op_data | OpRecords | op_jb_data | OpJobRecords |
| sys_sci | LiveCounters | sys_tcp | TcpDevices |
| stop_map | StopCodes | part_map | PartCodes |
| op_map | OpCodes | ng_map | NgCodes |
| jb_map | JobCodes | process_map | ProcessCodes |
| image_map | Images | sys_status | SystemStatuses |
| dbo.SyncState | SyncStates | OEE.Notices | Notices (same) |

Column rule: split on `_`, each token Pascal-case (`JOB_ORDER`->JobOrder, `NG_QTY`->NgQty, `PLAN_CT`->PlanCt, `T_T5`->TT5, `ACT_3`->Act3, `DESC_SUB7`->DescSub7, `T1`/`TP1`/`NG1` unchanged); `ID`/`IP` stay upper (CHR-Nexus PartID style). Overrides:
`INDEX_NO`,`Index` -> IndexNo · `PDT_IP` -> MachineIP · `PDT_ID` -> MachineID · `PDT_NAME` -> MachineName · `PDT_DATE` -> ProdDate ·
`PDT_SHIFT` -> ShiftNo · `TIME_START` -> StartTime · `TIME_END` -> EndTime · `TIME_BK` -> BreakTime · `PART_NUMBER`,`PART_NO` -> PartNo ·
`DESC` -> Description · `DESC_SHOT` -> DescShort · `OPERATER` -> Operator · `M_OPERATER_IN/OUT` -> OperatorIn/Out ·
`ACTT_n` -> ActTimen · `Enable`,`Enable2` -> IsEnabled, IsEnabled2 · `IMAGE_LOAD`,`IMAGE_LOAD2` -> Image, Image2 · `DT_IMAGE`,`DT_IMAGE2` -> ImageNo, ImageNo2 ·
`G_TIME_LINE` -> TimeLine · `SyncedAt` kept (it is already Nexus style; `Pallet.Pallets` uses SyncedAt too).
Resulting columns per table (types/nullability copied 1:1 from 01_CHR-OEE_schema.sql; IndexNo = PK clustered unless noted):
- HourlyActuals: IndexNo, MachineIP, MachineID, MachineName, StartTime, EndTime, ShiftNo, ProdDate, T1..T13, TP1..TP13, SyncedAt
- Breaks: IndexNo, MachineIP, MachineID, Bk, StartBreak, StopBreak, BkOn, SyncedAt
- HoldRecords: IndexNo, MachineIP, MachineID, MachineName, StartTime, Process, JobOrder, LotOrder, Qty, SyncedAt
- Images: IndexNo, Image, Image2, SyncedAt
- JobRecords: IndexNo, MachineIP, MachineID, MachineName, JobOrder, PartNo, StartTime, EndTime, BreakTime, Target, Actual, Ng, NgNew, OkNew, Ct, Lot, PHold, TT0..TT18, NG1..NG5, ShiftNo, ProdDate, JobStatus, LineName, SyncedAt
- LotRecords: IndexNo, MachineIP, MachineID, MachineName, JobOrder, LotOrder, PartNo, StartTime, EndTime, BreakTime, Target, Actual, Ng, Lot, PHold, TT0..TT18, NG1..NG5, ShiftNo, ProdDate, SyncedAt
- NcRecords: IndexNo, MachineIP, MachineID, MachineName, StartTime, Process, ProcessDetail, JobOrder, LotOrder, NcCode, NcDetail, NcQty, ShiftNo, ProdDate, SyncedAt
- NgRecords: IndexNo, MachineIP, MachineID, MachineName, StartTime, Process, ProcessDetail, JobOrder, LotOrder, NgCode, NgDetail, NgQty, ShiftNo, ProdDate, StopCode, StopSubCode, LineName, LineIndex, SyncedAt
- OpRecords: IndexNo, MachineIP, MachineID, MachineName, StartTime, StopUser, EndTime, Status, ShiftNo, ProdDate, SyncedAt
- OpJobRecords: OpRecords columns + JobOrder, LotNumber, PartNo, ActualIn, ActualOut
- ShiftJobResults: IndexNo, MachineIP, MachineID, MachineName, StartTime, EndTime, TotalTime, RunTime, PlanCt, Actual, OkData, Ng, Nc, Ava, Pfm, Qua, Oee, JobOrder, Model, PartNo, PartName, JobStartTime, CycleTime, Gravity, JobTarget, JobActual, JobNg, JobNc, LotNo, Operator, LotStartTime, LotTarget, LotActual, LotNg, LotNc, ShiftNo, ProdDate, PlanRt, Overtime, Target, SyncedAt
- ShiftResults: IndexNo, MachineIP, MachineID, MachineName, StartTime, EndTime, TotalTime, RunTime, PlanCt, Actual, OkData, Ng, Hold, Unhold, Ava, Pfm, Qua, Oee, ShiftNo, ProdDate, PlanRt, Overtime, Target, SyncedAt
- MachineStatuses: IndexNo, MachineIP, MachineID, MachineName, StartTime, EndTime, BreakTime, StopCode, StopSubCode, StopSubCodex, StopUser, JobOrder, LotNumber, ShiftNo, ProdDate, RpName, StartTimeRp, RpCase1..RpCase10, LineName, SyncedAt
- MachineStatusTemps: IndexNo .. LotNumber (same first 13 as MachineStatuses), SyncedAt
- DailyStops: IndexNo, MachineIP, MachineID, MachineName, StartTime, EndTime, TT0..TT18, ShiftNo, ProdDate, SyncedAt
- StopCodes: Code (PK), DescFull, DescShort, ColorOn, ColorOff, ColorText, DescSub1..DescSub100, ImageNo, ImageNo2, SyncedAt
- Clients: IndexNo, ClientNo, SyncedAt
- LiveCounters: IndexNo (PK, from `Index`), SciNo, IsEnabled, IsEnabled2, Act1..Act24, ActTime1..ActTime24, MachineName, Plan1..Plan24, X, Y, MapStatus, LineCode, LineName, OperatorIn, OperatorOut, LineIndex, LbData, SyncedAt
- SystemStatuses: IndexNo (NULL, heap - no PK at source either), TimeLine, SyncedAt
- TcpDevices: IndexNo (PK, from `Index`), IsEnabled, TcpName, SyncedAt
- UncRecords: IndexNo, MachineIP, MachineID, MachineName, StartTime, PartNo, PartName, JobOrder, LotOrder, NcCode, NcDetail, NcQty, UncCode, UncDetail, SyncedAt
- PartCodes / OpCodes / JobCodes / ProcessCodes: ID (PK), Code, Description, SyncedAt · NgCodes: same + IndexReport
- SyncStates: TableName (PK, new OEE name), LastIndexNo BIGINT, LastSyncAt · Notices: unchanged columns/CHECK/index from 02+03.
- ColumnMaps (new): SourceTable, SourceColumn (PK pair), TableName, ColumnName, IsKey BIT, IsBit BIT, CreatedDate. Seeded by script 186 = the single truth for the poller.
Keys/indexes: PK names `PK_Oee<Table>`, defaults `DF_Oee<Table>_SyncedAt`. Before writing 185, run a SELECT on CHR-OEE `sys.indexes` (non-PK) and recreate any found with `IX_Oee<Table>_<Cols>` (unsure if backfill added any - not checked).

## Slices (each shippable alone; order = top to bottom)
| # | what | files | who |
|---|---|---|---|
| 1 | Script 186: schema OEE + 29 tables + ColumnMaps seed, Main + Local, dry-run counts | `database/nexus/186_OEE_Into_Nexus_Schema.sql` + rollback | backend |
| 2 | Script 187: history copy CHR-OEE -> OEE.* (Main only, same server) | `database/nexus/187_OEE_Copy_From_CHR_OEE.sql` + rollback (DELETE copied rows) | backend |
| 3 | Local history copy (decision below) | `database/oee/recovery-scripts/` reuse (py SqlBulkCopy pattern) or none | backend |
| 4 | Code cutover: poller map layer + readers rename + conn switch + tests | `Services/Oee/OeeSyncService.cs`, `OeeAnalyticsService*.cs`, `OeeAlertService.cs`, `Controllers/Oee/OeeController.cs`, `Program.cs:95` comment, `CHR.Nexus.Api.Tests` | backend, tester |
| 5 | Parity + release + soak 14 days | - | tester, devops |
| 6 | Docs: DB dictionary desc json for 29 tables, scripts.json 186/187, handbook 09 row, skill + memory `oee-fis-system` | `docs/db-dictionary/desc/*.json`, `scripts.json` | docs |
| 7 | ~~Retire CHR-OEE~~ CANCELLED by นนท์: CHR-OEE kept | - | - |

### Slice 2 - copy method
- Per table: `INSERT OEE.<T> WITH (TABLOCK) (<new cols>) SELECT <old cols> FROM [CHR-OEE].dbo.<t> WHERE INDEX_NO > @done AND INDEX_NO <= @done + 100000 ORDER BY INDEX_NO`, loop, COMMIT per batch, print progress. Resumable: `@done` = MAX(IndexNo) already in target.
- Dimensions + LiveCounters: skip (poller refills them in its first tick / 5 min). SyncStates: do not copy (poller seeds from MAX(IndexNo), `OeeSyncService.cs:137`). Notices: copy (small, keeps "already sent" claims).
- Size/time: ~5.6M rows (4.1M + 1.47M backfill), ~0.6-0.8 GB data. Same-instance INSERT...SELECT: estimate 5-15 min. Run off-shift.
- Log: check `sys.databases.recovery_model_desc` for CHR-Nexus first. If FULL, log grows ~1-1.5x data (~1-2 GB) unless log backups run; batching alone does not shrink it under FULL. Check free disk on .56 data + log drives before (not checked).
- Old poller keeps writing CHR-OEE during the copy: fine, see cutover.

### Slice 3 - Local (DESKTOP SQLEXPRESS, 10 GB data limit per DB)
- Cross-server INSERT...SELECT not possible -> schema always (script 186); data = decision for นนท์:
  a) full history (+~0.8 GB) if Local data file + 0.8 GB < ~8 GB (check `sys.database_files` size on Local first, not checked), or
  b) last 3 months only, or c) none: a dev poller pointed at Local refills from MySQL whatever FiSMaC still holds.
- Default if no answer: (b).

### Slice 4 - code change
- Poller: replace INFORMATION_SCHEMA meta (`:238-249`) with `SELECT ... FROM OEE.ColumnMaps WHERE SourceTable=@t`. MySQL SELECT keeps source names (`:235`, `:122`, `:159`, `:187`); dest table + `ColumnMappings.Add(src, dst)` (`:229-230`), DELETE key col (`:205`), SyncState SQL (`:134-171`) use mapped names. Hot/Cold/Mutable/Dimension arrays stay source names.
- Startup self-check: every MySQL column of a synced table has a map row, else log + skip that table (never write a wrong column). Unit test: map seed covers every column in `01_CHR-OEE_schema.sql` and ColumnName values are unique per table.
- Destination conn: `GlobalConfig.ConnStr` (Main) instead of `OeeDest` in poller `:43`, `OeeAlertService.cs:36`, `OeeController.cs:27`. Keep `OeeSource` as is.
- Readers: rewrite the ~25 SQL sites to `OEE.<Table>` + new column names. C# DTO property names unchanged -> use `AS` aliases only where Dapper maps by name, so JSON/front-end do not change.
- `OeeAnalyticsService.cs:485` `dbo.SyncState` -> `OEE.SyncStates`.

### Slice 5 - cutover, zero downtime
1. Slices 1-2 done on Main; row counts verified (below).
2. Release slice 4 (normal deploy-pm2 restart, seconds). New poller seeds SyncStates = MAX(IndexNo) in OEE.* and pulls everything newer from MySQL (FiSMaC still has it; it is where CHR-OEE got it). Tail tables get one full rewrite (seen cache empty) - existing behaviour.
3. Dev PC API: update to the same build the same day (both pollers on the same OEE.SyncStates is safe: UPDLOCK row lock, `:151-157`). Any build still on OeeDest keeps writing only the old DB = harmless, but remove OeeDest from dev user-secrets.
4. No dual-write, no stop window needed.
Verification (tester, SELECT only):
- Per table: COUNT(*), MAX(IndexNo), `CHECKSUM_AGG(BINARY_CHECKSUM(<cols>))` for IndexNo <= copy cut-off, old vs new -> equal.
- After release: SyncStates.LastSyncAt moves every second; OEE.MachineStatuses MAX(IndexNo) = MySQL MAX(INDEX_NO) within seconds.
- Parity: same dates (today, last shift, one 2024 date) - every `/api/oee/*` JSON from old build (CHR-OEE) vs new build (OEE.*) on dev -> identical except timestamps.
- Screens: Model Line live +PCS, PLAY, OEE Real Time, alerts arrive once.

### Rollback
- Before DROP: revert release (old build uses OeeDest = CHR-OEE). Old poller catches up from its own watermarks (MySQL still has the rows). Lost: Notices claimed after cutover -> possible one duplicate alert.
- Scripts: 186_rollback drops OEE.* (only before slice 4 release), 187_rollback deletes copied rows.
- After DROP: restore the COPY_ONLY .bak.

## Approval Sheet
| # | what | why | risk | undo |
|---|---|---|---|---|
| - | (no approval, additive) Script 186 new schema/tables, script 187 INSERT into new empty tables, Main + Local | move OEE into CHR-Nexus | log growth / disk on .56 | 186/187 rollback |
| 1 | Code cutover: OEE stops writing to CHR-OEE (changes where users' OEE data comes from) | the move itself | number drift if a column is mis-mapped | revert release (old DB intact) |
| 2 | CHR-OEE: `BACKUP DATABASE ... COPY_ONLY` + `RESTORE VERIFYONLY`, then `ALTER DATABASE [CHR-OEE] SET OFFLINE` after 14-day soak | prove nothing still reads it | a forgotten reader breaks (recovery-scripts py, other tools) | `SET ONLINE` |
| 3 | `DROP DATABASE [CHR-OEE]` on .56 (+ Local copy if one exists - not checked) after 7 days offline | นนท์'s request; free ~1 GB+ | history loss if .bak bad | restore .bak (keep it 90 days) |
| 4 | Delete `OeeDest` from user-secrets / .56 config | no dead config | none | re-add |

## Risks
- Mis-mapped column = silent wrong numbers -> map table + unit test + JSON parity check (slice 5).
- Main DB growth (+~1 GB data, log on FULL) shares disk/backup window with production CHR-Nexus; backup job time grows.
- Poller now writes every second into the main DB: same load as before, same instance, but now inside the CHR-Nexus log/backup. Watch log size first week.
- Local Express 10 GB cap (sizes not checked).
- Old references: `database/oee/02,03` guards, `recovery-scripts/*.py`, `chr-nexus-house/SKILL.md`, memory `oee-fis-system.md` -> update in slice 6.
- Semantic names guessed for unclear FiSMaC columns (op_*, T_T0..18 = TT0..18, TP1..13, Bk*, LbData) - นนท์ to review the map in script 185 before slice 4.

## Checked by main session 2026-12-18 (SELECT only)
- Main CHR-Nexus and CHR-OEE are on the SAME server (PAPYRUS-DB, Standard Edition): cross-DB INSERT...SELECT works.
- Main CHR-Nexus: FULL recovery, data 264 MB, LOG 17,864 MB (no log backups being taken) -> before slice 2 ask นนท์ to set up log backups or approve SIMPLE; copying ~0.7 GB adds more log.
- CHR-OEE: FULL, data 712 MB, log 840 MB (after the 2026-12-18 backfill, ~5.5M rows).
- Local DESKTOP SQLEXPRESS CHR-NEXUS: SIMPLE, data 136 MB, no CHR-OEE copy -> full history fits the 10 GB cap.

## Unsure / not checked
- No SQL run (no DB access here): row counts, sizes, recovery model, free disk, non-PK indexes on CHR-OEE, whether Local has a CHR-OEE copy, server-name match Main vs OeeDest.
- Whether any tool outside this repo reads CHR-OEE (offline step #2 is the test).
