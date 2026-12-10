-- ============================================================================
-- rollback 116: bring Store Sideline / FINAL stock cards back from the *_Bak116 tables  (CHR-Nexus only)
--   restores the old CHECKs, Master.LineSideStores rows (same StoreID) + NextStoreID, Workstations.StoreID,
--   Nexus.Stocks rows (same StockID) + ProductControlSettings + StockBarcodeFormats, Kanban.FlowSteps Zone / Point.
--   Backup tables are kept (delete them by hand when no longer needed). Log rows written by 116 stay (history).
--   @Commit = 0 -> dry-run. Safe to re-run.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID(N'Nexus.Stocks_Bak116', N'U') IS NULL OR OBJECT_ID(N'Kanban.FlowSteps_Bak116', N'U') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus after 116_Clear_Store_Sideline.sql (backup tables missing) - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit bit = 0;

BEGIN TRAN;

-- old checks first (rows below need them)
IF OBJECT_ID(N'Kanban.CK_FlowSteps_Point', N'C') IS NOT NULL ALTER TABLE Kanban.FlowSteps DROP CONSTRAINT CK_FlowSteps_Point;
IF OBJECT_ID(N'Nexus.CK_Stocks_StockGroup', N'C') IS NOT NULL ALTER TABLE Nexus.Stocks DROP CONSTRAINT CK_Stocks_StockGroup;
ALTER TABLE Nexus.Stocks ADD CONSTRAINT CK_Stocks_StockGroup CHECK (StockGroup IN (N'COATING', N'SIDELINE', N'FINAL'));
IF OBJECT_ID(N'Master.CK_LineSideStores_Type', N'C') IS NOT NULL ALTER TABLE Master.LineSideStores DROP CONSTRAINT CK_LineSideStores_Type;
ALTER TABLE Master.LineSideStores ADD CONSTRAINT CK_LineSideStores_Type CHECK (StoreType IN (N'LINESIDE', N'FINAL', N'FG'));
IF OBJECT_ID(N'Master.DF_LineSideStores_Type', N'D') IS NOT NULL ALTER TABLE Master.LineSideStores DROP CONSTRAINT DF_LineSideStores_Type;
ALTER TABLE Master.LineSideStores ADD CONSTRAINT DF_LineSideStores_Type DEFAULT (N'LINESIDE') FOR StoreType;

-- line-side stores (NextStoreID after all rows are back)
DECLARE @cols NVARCHAR(MAX) = (SELECT STRING_AGG(QUOTENAME(name), N', ') WITHIN GROUP (ORDER BY column_id) FROM sys.columns WHERE object_id = OBJECT_ID(N'Master.LineSideStores') AND name <> N'NextStoreID');
EXEC (N'SET IDENTITY_INSERT Master.LineSideStores ON;
INSERT Master.LineSideStores (' + @cols + N') SELECT ' + @cols + N' FROM Master.LineSideStores_Bak116 b
WHERE NOT EXISTS (SELECT 1 FROM Master.LineSideStores s WHERE s.StoreID = b.StoreID);
SET IDENTITY_INSERT Master.LineSideStores OFF;');
UPDATE s SET NextStoreID = b.NextStoreID FROM Master.LineSideStores s JOIN Master.LineSideStores_Bak116 b ON b.StoreID = s.StoreID;
DECLARE @rLs INT = (SELECT COUNT(1) FROM Master.LineSideStores s JOIN Master.LineSideStores_Bak116 b ON b.StoreID = s.StoreID);

UPDATE w SET StoreID = b.StoreID FROM Master.Workstations w JOIN Master.Workstations_Bak116 b ON b.StationID = w.StationID
WHERE b.StoreID IS NOT NULL AND w.StoreID IS NULL;
DECLARE @rWs INT = @@ROWCOUNT;

-- stock cards
SET @cols = (SELECT STRING_AGG(QUOTENAME(name), N', ') WITHIN GROUP (ORDER BY column_id) FROM sys.columns WHERE object_id = OBJECT_ID(N'Nexus.Stocks'));
EXEC (N'SET IDENTITY_INSERT Nexus.Stocks ON;
INSERT Nexus.Stocks (' + @cols + N') SELECT ' + @cols + N' FROM Nexus.Stocks_Bak116 b
WHERE NOT EXISTS (SELECT 1 FROM Nexus.Stocks s WHERE s.StockID = b.StockID OR s.StockCode = b.StockCode);
SET IDENTITY_INSERT Nexus.Stocks OFF;');
DECLARE @rStk INT = (SELECT COUNT(1) FROM Nexus.Stocks s JOIN Nexus.Stocks_Bak116 b ON b.StockID = s.StockID);
INSERT Nexus.ProductControlSettings SELECT b.* FROM Nexus.ProductControlSettings_Bak116 b
WHERE EXISTS (SELECT 1 FROM Nexus.Stocks s WHERE s.StockID = b.StockID) AND NOT EXISTS (SELECT 1 FROM Nexus.ProductControlSettings p WHERE p.StockID = b.StockID);
DECLARE @rPcs INT = @@ROWCOUNT;
INSERT Nexus.StockBarcodeFormats SELECT b.* FROM Nexus.StockBarcodeFormats_Bak116 b
WHERE EXISTS (SELECT 1 FROM Nexus.Stocks s WHERE s.StockID = b.StockID) AND NOT EXISTS (SELECT 1 FROM Nexus.StockBarcodeFormats f WHERE f.StockID = b.StockID AND f.FormatID = b.FormatID);
DECLARE @rFmt INT = @@ROWCOUNT;

-- flow steps
UPDATE f SET Zone = b.Zone, Point = b.Point FROM Kanban.FlowSteps f JOIN Kanban.FlowSteps_Bak116 b ON b.KanbanID = f.KanbanID AND b.Seq = f.Seq
WHERE f.Zone <> b.Zone OR f.Point <> b.Point;
DECLARE @rSteps INT = @@ROWCOUNT;

SELECT @rLs AS LineSideRows, @rWs AS StationsStore, @rStk AS Stocks, @rPcs AS PcsRows, @rFmt AS FormatRows, @rSteps AS FlowSteps;

IF @Commit = 1 COMMIT; ELSE ROLLBACK;
PRINT CASE WHEN @Commit = 1 THEN N'COMMITTED' ELSE N'DRY-RUN rolled back' END;
GO
SET NOEXEC OFF;
GO
