-- ============================================================================
-- 108_Hide_Sub_No_MaxMin.sql : STORE-SUB shows only parts that have MAX / MIN  (CHR-Nexus only)
--   นนท์ 2026-12-01 (approved): hide every STORE-SUB part whose MaxQuantity = 0 and MinQuantity = 0 (409 rows, all qty 0).
--   Only PartStocks.IsShow 1 -> 0 · nothing deleted · scanning unchanged (membership ignores IsShow).
--   Backup: Nexus.PartStocks_Bak108 (StockID, PartID, IsShow before). Rollback: 108_Hide_Sub_No_MaxMin_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @sub INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = 'STORE-SUB');
IF @sub IS NULL BEGIN RAISERROR(N'STORE-SUB not found - nothing was changed', 16, 1); RETURN; END
IF OBJECT_ID(N'Nexus.PartStocks_Bak108', N'U') IS NULL
    CREATE TABLE Nexus.PartStocks_Bak108 (StockID INT NOT NULL, PartID INT NOT NULL, IsShow BIT NULL, BackupDate DATETIME NOT NULL DEFAULT (GETDATE()), CONSTRAINT PK_PartStocks_Bak108 PRIMARY KEY (StockID, PartID));
BEGIN TRAN;
    INSERT INTO Nexus.PartStocks_Bak108 (StockID, PartID, IsShow)
    SELECT ps.StockID, ps.PartID, ps.IsShow FROM Nexus.PartStocks ps
    WHERE ps.StockID = @sub AND ps.IsShow = 1 AND ISNULL(ps.MaxQuantity, 0) = 0 AND ISNULL(ps.MinQuantity, 0) = 0
      AND NOT EXISTS (SELECT 1 FROM Nexus.PartStocks_Bak108 b WHERE b.StockID = ps.StockID AND b.PartID = ps.PartID);
    UPDATE ps SET IsShow = 0, UpdatedDate = GETDATE()
    FROM Nexus.PartStocks ps
    WHERE ps.StockID = @sub AND ps.IsShow = 1 AND ISNULL(ps.MaxQuantity, 0) = 0 AND ISNULL(ps.MinQuantity, 0) = 0;
    DECLARE @hidden INT = @@ROWCOUNT;
COMMIT;
SELECT Hidden = @hidden, StillShown = (SELECT COUNT(1) FROM Nexus.PartStocks WHERE StockID = @sub AND IsShow = 1);
GO
SET NOEXEC OFF;
GO
