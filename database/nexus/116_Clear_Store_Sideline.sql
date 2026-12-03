-- ============================================================================
-- 116_Clear_Store_Sideline.sql : clear Store Sideline · FINAL = workstation-type point  (CHR-Nexus only)
--   นนท์ 2026-12-03: "Store Sideline ที่มีก็เครียร์ออกไปเลย" (PLAN-production-floor.md S1)
--   Flow point types after this: ZONE workstation · STORE (STORE-SUB / STORE-FG only) · FINAL (workstation-type, no stock)
--   1) backup first: Nexus.Stocks / ProductControlSettings / StockBarcodeFormats, Master.LineSideStores / Workstations, Kanban.FlowSteps
--      -> *_Bak116 tables (used by the rollback script)
--   2) delete the empty stock cards of group SIDELINE / FINAL (STORE-SL(...) x4 + FINAL-EDP) + their ProductControlSettings /
--      StockBarcodeFormats rows; ABORT when any of them still has parts / scans / coils / transfers / imports (anything but those 2 tables)
--      each delete is kept in Nexus.StockDeleteLogs + Nexus.SystemLogs (like the app). Nexus.Permissions is NOT touched (shared with CIMS).
--   3) Master.LineSideStores: LINESIDE rows deleted, FINAL rows kept = the registered FINAL points (no stock card any more)
--      Master.Workstations.StoreID -> NULL (FinalID stays: FINAL points are kept)
--   4) Kanban.FlowSteps: a step on a deleted line-side store -> Zone 'STORE', Point 'STORE-SUB' · a step on a FINAL -> Zone 'FINAL'
--      Kanban.OrderSteps (orders already made) are NOT changed - history text only.
--   5) CHECKs: Stocks.StockGroup = COATING only · LineSideStores.StoreType = FINAL only (default FINAL)
--      · FlowSteps: no 'LINE-SIDE STORE' zone, a 'STORE' step points at STORE-SUB / STORE-FG
--   @Commit = 0 -> dry-run (prints counts, rolls back). Safe to re-run.
-- Rollback: 116_Clear_Store_Sideline_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus' OR COL_LENGTH(N'Master.LineSideStores', N'StoreType') IS NULL OR COL_LENGTH(N'Master.Workstations', N'FinalID') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus after 102 / 103 - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit bit = 0;

BEGIN TRAN;

-- ---------------------------------------------------------------- what goes
DECLARE @stk TABLE (StockID INT PRIMARY KEY, StockCode NVARCHAR(30) NOT NULL);
INSERT @stk SELECT StockID, StockCode FROM Nexus.Stocks WHERE StockGroup IN (N'SIDELINE', N'FINAL');

-- abort when a stock still holds anything (every *StockID column except the 2 setup tables + backups)
DECLARE @chk NVARCHAR(MAX) = N'', @busy INT = 0;
SELECT @chk += N' + (SELECT COUNT(1) FROM ' + QUOTENAME(s.name) + N'.' + QUOTENAME(t.name) + N' x JOIN #stk k ON k.StockID = x.' + QUOTENAME(c.name) + N')'
FROM sys.columns c JOIN sys.tables t ON t.object_id = c.object_id JOIN sys.schemas s ON s.schema_id = t.schema_id
WHERE c.name LIKE N'%StockID' AND TYPE_NAME(c.user_type_id) = N'int' AND s.name <> N'SyncBak' AND t.name NOT LIKE N'%[_]Bak%'
  AND t.object_id NOT IN (OBJECT_ID(N'Nexus.Stocks'), OBJECT_ID(N'Nexus.ProductControlSettings'), OBJECT_ID(N'Nexus.StockBarcodeFormats'), OBJECT_ID(N'Nexus.StockDeleteLogs'));
SELECT StockID, StockCode INTO #stk FROM @stk;
SET @chk = N'SELECT @n = 0' + @chk
         + N' + (SELECT COUNT(1) FROM Nexus.StockTransfers x JOIN #stk k ON k.StockCode IN (x.FromStockCode, x.ToStockCode))'
         + N' + (SELECT COUNT(1) FROM Nexus.MinReports x JOIN #stk k ON k.StockCode = x.StockCode)'
         + N' + (SELECT COUNT(1) FROM Nexus.CoilManageLog x JOIN #stk k ON k.StockCode = x.StockCode)';
EXEC sp_executesql @chk, N'@n INT OUTPUT', @n = @busy OUTPUT;
IF @busy > 0
BEGIN
    ROLLBACK;
    RAISERROR(N'ABORT: SIDELINE / FINAL stocks still have %d data rows (parts / scans / coils / transfers...) - nothing was changed', 16, 1, @busy);
    RETURN;
END

-- ---------------------------------------------------------------- 1) backups (only rows not backed up yet)
IF OBJECT_ID(N'Nexus.Stocks_Bak116', N'U') IS NULL SELECT TOP 0 * INTO Nexus.Stocks_Bak116 FROM Nexus.Stocks;
IF OBJECT_ID(N'Nexus.ProductControlSettings_Bak116', N'U') IS NULL SELECT TOP 0 * INTO Nexus.ProductControlSettings_Bak116 FROM Nexus.ProductControlSettings;
IF OBJECT_ID(N'Nexus.StockBarcodeFormats_Bak116', N'U') IS NULL SELECT TOP 0 * INTO Nexus.StockBarcodeFormats_Bak116 FROM Nexus.StockBarcodeFormats;
IF OBJECT_ID(N'Master.LineSideStores_Bak116', N'U') IS NULL SELECT TOP 0 * INTO Master.LineSideStores_Bak116 FROM Master.LineSideStores;
IF OBJECT_ID(N'Master.Workstations_Bak116', N'U') IS NULL SELECT TOP 0 CAST(StationID AS INT) AS StationID, StoreID, FinalID INTO Master.Workstations_Bak116 FROM Master.Workstations;
IF OBJECT_ID(N'Kanban.FlowSteps_Bak116', N'U') IS NULL SELECT TOP 0 * INTO Kanban.FlowSteps_Bak116 FROM Kanban.FlowSteps;

-- identity columns copied by SELECT INTO keep IDENTITY -> insert with IDENTITY_INSERT via a column list
DECLARE @cols NVARCHAR(MAX) = (SELECT STRING_AGG(QUOTENAME(name), N', ') WITHIN GROUP (ORDER BY column_id) FROM sys.columns WHERE object_id = OBJECT_ID(N'Nexus.Stocks'));
EXEC (N'SET IDENTITY_INSERT Nexus.Stocks_Bak116 ON;
INSERT Nexus.Stocks_Bak116 (' + @cols + N') SELECT ' + @cols + N' FROM Nexus.Stocks s
WHERE s.StockGroup IN (N''SIDELINE'', N''FINAL'') AND NOT EXISTS (SELECT 1 FROM Nexus.Stocks_Bak116 b WHERE b.StockID = s.StockID);
SET IDENTITY_INSERT Nexus.Stocks_Bak116 OFF;');
DECLARE @bStocks INT = (SELECT COUNT(1) FROM Nexus.Stocks_Bak116 b JOIN #stk k ON k.StockID = b.StockID);

INSERT Nexus.ProductControlSettings_Bak116 SELECT p.* FROM Nexus.ProductControlSettings p JOIN #stk k ON k.StockID = p.StockID
WHERE NOT EXISTS (SELECT 1 FROM Nexus.ProductControlSettings_Bak116 b WHERE b.StockID = p.StockID);
INSERT Nexus.StockBarcodeFormats_Bak116 SELECT f.* FROM Nexus.StockBarcodeFormats f JOIN #stk k ON k.StockID = f.StockID
WHERE NOT EXISTS (SELECT 1 FROM Nexus.StockBarcodeFormats_Bak116 b WHERE b.StockID = f.StockID AND b.FormatID = f.FormatID);

SET @cols = (SELECT STRING_AGG(QUOTENAME(name), N', ') WITHIN GROUP (ORDER BY column_id) FROM sys.columns WHERE object_id = OBJECT_ID(N'Master.LineSideStores'));
EXEC (N'SET IDENTITY_INSERT Master.LineSideStores_Bak116 ON;
INSERT Master.LineSideStores_Bak116 (' + @cols + N') SELECT ' + @cols + N' FROM Master.LineSideStores s
WHERE NOT EXISTS (SELECT 1 FROM Master.LineSideStores_Bak116 b WHERE b.StoreID = s.StoreID);
SET IDENTITY_INSERT Master.LineSideStores_Bak116 OFF;');

INSERT Master.Workstations_Bak116 (StationID, StoreID, FinalID) SELECT w.StationID, w.StoreID, w.FinalID FROM Master.Workstations w
WHERE (w.StoreID IS NOT NULL OR w.FinalID IS NOT NULL) AND NOT EXISTS (SELECT 1 FROM Master.Workstations_Bak116 b WHERE b.StationID = w.StationID);

-- flow steps that change: on a line-side store / FINAL code (any zone) or the old 'LINE-SIDE STORE' zone
INSERT Kanban.FlowSteps_Bak116 SELECT f.* FROM Kanban.FlowSteps f
WHERE (f.Zone = N'LINE-SIDE STORE' OR EXISTS (SELECT 1 FROM Master.LineSideStores s WHERE s.StoreCode = f.Point))
  AND NOT EXISTS (SELECT 1 FROM Kanban.FlowSteps_Bak116 b WHERE b.KanbanID = f.KanbanID AND b.Seq = f.Seq);

-- ---------------------------------------------------------------- 2) stock cards
INSERT Nexus.StockDeleteLogs (StockID, StockCode, StockName, ItemCount, TotalQuantity, REASON, UserID, DeletedDate)
SELECT s.StockID, s.StockCode, s.StockName, 0, 0, N'116_Clear_Store_Sideline: Store Sideline / FINAL cleared (นนท์ 2026-12-03)', 'SCRIPT116', GETDATE()
FROM Nexus.Stocks s JOIN #stk k ON k.StockID = s.StockID;
-- SystemLogs.UserID must be a Nexus.Users row (FK): 2124 = นนท์, who approved this clear-out
INSERT Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate)
SELECT '2124', N'STOCK_DELETE', CONCAT(N'Deleted stock ', s.StockCode, N' (', s.StockName, N') | group ', s.StockGroup, N' | Items: 0 | Reason: Store Sideline / FINAL cleared (script 116)'), s.StockCode, GETDATE()
FROM Nexus.Stocks s JOIN #stk k ON k.StockID = s.StockID;

DELETE p FROM Nexus.ProductControlSettings p JOIN #stk k ON k.StockID = p.StockID;
DECLARE @dPcs INT = @@ROWCOUNT;
DELETE f FROM Nexus.StockBarcodeFormats f JOIN #stk k ON k.StockID = f.StockID;
DECLARE @dFmt INT = @@ROWCOUNT;
DELETE s FROM Nexus.Stocks s JOIN #stk k ON k.StockID = s.StockID;
DECLARE @dStk INT = @@ROWCOUNT;

-- ---------------------------------------------------------------- 4) flow steps (before the line-side rows go: matched by code)
UPDATE f SET Zone = N'STORE', Point = N'STORE-SUB' FROM Kanban.FlowSteps f
WHERE f.Zone = N'LINE-SIDE STORE' OR EXISTS (SELECT 1 FROM Master.LineSideStores s WHERE s.StoreCode = f.Point AND s.StoreType <> N'FINAL');
DECLARE @uSub INT = @@ROWCOUNT;
UPDATE f SET Zone = N'FINAL' FROM Kanban.FlowSteps f
WHERE f.Zone <> N'FINAL' AND EXISTS (SELECT 1 FROM Master.LineSideStores s WHERE s.StoreCode = f.Point AND s.StoreType = N'FINAL');
DECLARE @uFin INT = @@ROWCOUNT;

-- ---------------------------------------------------------------- 3) line-side stores / workstations
UPDATE Master.Workstations SET StoreID = NULL WHERE StoreID IS NOT NULL;
DECLARE @uWs INT = @@ROWCOUNT;
UPDATE Master.ProductionZones SET StoreID = NULL WHERE StoreID IN (SELECT StoreID FROM Master.LineSideStores WHERE StoreType <> N'FINAL');
DECLARE @uZone INT = @@ROWCOUNT;
UPDATE Master.LineSideStores SET NextStoreID = NULL WHERE NextStoreID IS NOT NULL;
DELETE FROM Master.LineSideStores WHERE StoreType <> N'FINAL';
DECLARE @dLs INT = @@ROWCOUNT;

-- ---------------------------------------------------------------- 5) checks
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_Stocks_StockGroup' AND definition LIKE N'%SIDELINE%')
BEGIN
    ALTER TABLE Nexus.Stocks DROP CONSTRAINT CK_Stocks_StockGroup;
    ALTER TABLE Nexus.Stocks ADD CONSTRAINT CK_Stocks_StockGroup CHECK (StockGroup IN (N'COATING'));
END
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_LineSideStores_Type' AND definition LIKE N'%LINESIDE%')
BEGIN
    ALTER TABLE Master.LineSideStores DROP CONSTRAINT CK_LineSideStores_Type;
    ALTER TABLE Master.LineSideStores ADD CONSTRAINT CK_LineSideStores_Type CHECK (StoreType = N'FINAL');
END
IF EXISTS (SELECT 1 FROM sys.default_constraints WHERE name = N'DF_LineSideStores_Type' AND definition LIKE N'%LINESIDE%')
BEGIN
    ALTER TABLE Master.LineSideStores DROP CONSTRAINT DF_LineSideStores_Type;
    ALTER TABLE Master.LineSideStores ADD CONSTRAINT DF_LineSideStores_Type DEFAULT (N'FINAL') FOR StoreType;
END
IF OBJECT_ID(N'Kanban.CK_FlowSteps_Point', N'C') IS NULL
    ALTER TABLE Kanban.FlowSteps ADD CONSTRAINT CK_FlowSteps_Point
        CHECK (Zone <> N'LINE-SIDE STORE' AND (Zone <> N'STORE' OR Point IN (N'STORE-SUB', N'STORE-FG')));

SELECT @busy AS BusyRows, @bStocks AS StocksBackedUp, @dStk AS StocksDeleted, @dPcs AS PcsDeleted, @dFmt AS FormatsDeleted,
       @uSub AS StepsToStoreSub, @uFin AS StepsToFinal, @uWs AS StationsStoreNull, @uZone AS ZonesStoreNull, @dLs AS LineSideDeleted,
       (SELECT COUNT(1) FROM Master.LineSideStores) AS FinalPointsLeft;
SELECT k.KanbanCode, f.Seq, f.Zone, f.Point FROM Kanban.FlowSteps f JOIN Kanban.Kanbans k ON k.KanbanID = f.KanbanID ORDER BY k.KanbanCode, f.Seq;

IF @Commit = 1 COMMIT; ELSE ROLLBACK;
PRINT CASE WHEN @Commit = 1 THEN N'COMMITTED' ELSE N'DRY-RUN rolled back' END;
GO
SET NOEXEC OFF;
GO
