-- ============================================================================
-- 166_Drop_Unused_Backup_Tables.sql : drop the backup / log tables that no system uses (CHR-Nexus only)
--   100 tables made by earlier fix scripts (_Bak / Bak_ / SyncBak / *Log / *_Deleted98 / MST_PERM_BAK).
--   Verified 2026-12-11: no code, view, proc, trigger, FK, synonym, other DB or sibling app reads them.
--   @Scope = 'OLD' -> only tables created before 2026-12-08 · 'ALL' -> all 100.
--   Sets are dropped whole (132 / 134 rollbacks loop over their sets).
--   The rollback scripts of the dropped backups stop working; there is no rollback for this script
--   (copy before 2026-12-07 kept in DB CHR-Nexus-Restore-20261207). @Commit = 0 -> dry-run.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0, @Scope VARCHAR(3) = 'ALL';
DECLARE @t TABLE (Name NVARCHAR(256));
INSERT @t VALUES
(N'dbo.MST_PERM_BAK_20261004'),
(N'EDP.PlanCards_Bak154'),
(N'Kanban.AccClears_Bak132'),
(N'Kanban.AccClears_Bak134'),
(N'Kanban.Bak_Wip_FlowSteps_20261208'),
(N'Kanban.Bak_Wip_OrderSteps_20261208'),
(N'Kanban.CardMoves_Bak125'),
(N'Kanban.CardMoves_Bak132'),
(N'Kanban.CardMoves_Bak134'),
(N'Kanban.Cards_Bak125'),
(N'Kanban.Cards_Bak132'),
(N'Kanban.Cards_Bak134'),
(N'Kanban.CardStepPcs_Bak125'),
(N'Kanban.CardStepPcs_Bak132'),
(N'Kanban.CardStepPcs_Bak134'),
(N'Kanban.FlowSteps_Bak116'),
(N'Kanban.Orders_Bak125'),
(N'Kanban.Orders_Bak132'),
(N'Kanban.Orders_Bak134'),
(N'Kanban.OrderSteps_Bak125'),
(N'Kanban.OrderSteps_Bak132'),
(N'Kanban.OrderSteps_Bak134'),
(N'Kanban.PointState_Bak125'),
(N'Kanban.PointState_Bak132'),
(N'Kanban.PointState_Bak134'),
(N'Kanban.Receipts_Bak125'),
(N'Kanban.Receipts_Bak132'),
(N'Kanban.Receipts_Bak134'),
(N'Kanban.Scans_Bak125'),
(N'Kanban.Scans_Bak132'),
(N'Kanban.Scans_Bak134'),
(N'Kanban.StationSessions_Bak125'),
(N'Kanban.StationSessions_Bak132'),
(N'Kanban.StationSessions_Bak134'),
(N'Kanban.StationState_Bak125'),
(N'Kanban.StationState_Bak132'),
(N'Kanban.StationState_Bak134'),
(N'Kanban.WorkLogs_Bak125'),
(N'Kanban.WorkLogs_Bak132'),
(N'Kanban.WorkLogs_Bak134'),
(N'Master.Customers_Bak78'),
(N'Master.LineSideStores_Bak116'),
(N'Master.Workstations_Bak116'),
(N'Nexus.Bak_Coils_20261208'),
(N'Nexus.Bak_Coils_20261210'),
(N'Nexus.Bak_DeductMisses_20261208'),
(N'Nexus.Bak_Parts_20261210'),
(N'Nexus.Bak_PartStocks_160'),
(N'Nexus.Bak_PartStocks_20261210'),
(N'Nexus.Bak_PartStocks_SUB_20261208'),
(N'Nexus.Bak_ScanTx_158'),
(N'Nexus.Bak_ScanTx_160'),
(N'Nexus.Bak_ScanTx_161'),
(N'Nexus.Bak_ScanTx_162'),
(N'Nexus.Bak_Wip_Perms_20261208'),
(N'Nexus.Bak_Wip_Stocks_20261208'),
(N'Nexus.Bak_Wip2_PartImg_20261209'),
(N'Nexus.Bak_Wip2_WoImg_20261209'),
(N'Nexus.BarcodeFormats_Bak109'),
(N'Nexus.Parts_Bak111'),
(N'Nexus.Parts_Bak114'),
(N'Nexus.Parts_Bak83'),
(N'Nexus.Parts_Bak84'),
(N'Nexus.Parts_Bak99'),
(N'Nexus.PartStocks_Bak108'),
(N'Nexus.PartStocks_Bak111'),
(N'Nexus.PartStocks_Bak112'),
(N'Nexus.PartStocks_Bak114'),
(N'Nexus.PartStocks_Bak123'),
(N'Nexus.PartStocks_Bak127'),
(N'Nexus.PartStocks_Bak132'),
(N'Nexus.ProductControlSettings_Bak116'),
(N'Nexus.ScanTransactions_Bak126'),
(N'Nexus.ScanTransactions_Bak132'),
(N'Nexus.ScanTransactions_Deleted98'),
(N'Nexus.StockBarcodeFormats_Bak116'),
(N'Nexus.Stocks_Bak101'),
(N'Nexus.Stocks_Bak116'),
(N'Pallet.Bak_PalletMoves_164'),
(N'Pallet.Bak_PalletMoves_165'),
(N'Pallet.Bak_Pallets_164'),
(N'Pallet.Bak_Pallets_165'),
(N'PC.Wof115Log'),
(N'PC.Wof95Log'),
(N'ProductionPlan.DailyActuals_Bak142'),
(N'ProductionPlan.WorkloadRef_Bak137'),
(N'ProductionPlan.WorkloadRef_Bak152'),
(N'SyncBak.CoilMoves_20261026_1003'),
(N'SyncBak.Coils_20261026_1003'),
(N'SyncBak.DeductMisses_20261026_1003'),
(N'SyncBak.Parts_20261026_1003'),
(N'SyncBak.PartStocks_20261026_1003'),
(N'SyncBak.Permissions_20261026_1003'),
(N'SyncBak.PRDetails_20261026_1003'),
(N'SyncBak.PRHeaders_20261026_1003'),
(N'SyncBak.ScanTransactions_20261026_1003'),
(N'SyncBak.StockTransfers_20261026_1003'),
(N'SyncBak.SystemLogs_20261026_1003'),
(N'SyncBak.Users_20261026_1003'),
(N'SyncBak.UserScanStocks_20261026_1003');
DECLARE @drop TABLE (Name NVARCHAR(256), RowsN BIGINT, Created DATE);
INSERT @drop
SELECT x.Name, (SELECT SUM(p.rows) FROM sys.partitions p WHERE p.object_id = o.object_id AND p.index_id IN (0, 1)), o.create_date
FROM @t x JOIN sys.tables o ON o.object_id = OBJECT_ID(x.Name)
WHERE @Scope = 'ALL' OR o.create_date < '2026-12-08';
-- guard: nothing in the list may be referenced by a module or FK
IF EXISTS (SELECT 1 FROM @drop d JOIN sys.sql_expression_dependencies e ON e.referenced_id = OBJECT_ID(d.Name))
   OR EXISTS (SELECT 1 FROM @drop d JOIN sys.foreign_keys f ON f.referenced_object_id = OBJECT_ID(d.Name))
BEGIN RAISERROR(N'A listed table is referenced - nothing was changed', 16, 1); RETURN; END
SELECT Name, RowsN, Created FROM @drop ORDER BY Name;
BEGIN TRAN;
DECLARE @n NVARCHAR(256), @sql NVARCHAR(600), @c INT = 0;
DECLARE cur CURSOR LOCAL FAST_FORWARD FOR SELECT Name FROM @drop;
OPEN cur; FETCH cur INTO @n;
WHILE @@FETCH_STATUS = 0
BEGIN
    SET @sql = N'DROP TABLE ' + QUOTENAME(PARSENAME(@n, 2)) + N'.' + QUOTENAME(PARSENAME(@n, 1));
    EXEC (@sql); SET @c += 1;
    FETCH cur INTO @n;
END
CLOSE cur; DEALLOCATE cur;
PRINT CONCAT('tables dropped: ', @c, ' (scope ', @Scope, ')');
SELECT COUNT(*) AS tables_left FROM sys.tables;
IF @Commit = 1 BEGIN COMMIT; PRINT 'COMMITTED'; END ELSE BEGIN ROLLBACK; PRINT 'DRY-RUN - rolled back'; END
GO
