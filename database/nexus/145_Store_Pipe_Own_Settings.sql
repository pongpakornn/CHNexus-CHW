-- ============================================================================
-- 145_Store_Pipe_Own_Settings.sql : STORE-PIPE stands on its own (pipe type), no Component (STORE-CPN) layout left  (CHR-Nexus only)
--   Script 144 copied the Product Control layout of STORE-CPN (MODEL / SUPPLIER fields).
--   Pipe items have no model / supplier -> own layout: list IMAGE, CODE, NAME, PACKSIZE · form IMAGE, CATEGORY, CODE, NAME, PACKSIZE.
--   Stock stays StockType PIPE (own icon, own Master Data menu "Pipe Information"). Only the row script 144 created
--   and nobody changed yet (UpdatedBy SCRIPT144) is touched. Safe to re-run.
-- Rollback: 145_Store_Pipe_Own_Settings_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @pipe INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = 'STORE-PIPE' AND StockType = 'PIPE');
IF @pipe IS NULL BEGIN RAISERROR(N'STORE-PIPE (PIPE) not found - nothing was changed', 16, 1); RETURN; END
BEGIN TRAN;
    UPDATE Nexus.ProductControlSettings
    SET ColumnOrder = 'IMAGE,CODE,NAME,PACKSIZE', FormFields = 'IMAGE,CATEGORY,CODE,NAME,PACKSIZE', UpdatedBy = 'SCRIPT145', UpdatedDate = GETDATE()
    WHERE StockID = @pipe AND UpdatedBy = 'SCRIPT144';
    DECLARE @n INT = @@ROWCOUNT;
    INSERT INTO Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate, ComputerName)
    VALUES ('2124', 'STOCK_SETTING', CONCAT(N'STORE-PIPE own Product Control layout (no MODEL / SUPPLIER) rows ', @n), N'145_Store_Pipe_Own_Settings', GETDATE(), HOST_NAME());
COMMIT;
SELECT Updated = @n;
SELECT s.StockCode, s.StockType, s.GroupBy, p.ColumnOrder, p.FormFields FROM Nexus.Stocks s JOIN Nexus.ProductControlSettings p ON p.StockID = s.StockID WHERE s.StockID = @pipe;
GO
SET NOEXEC OFF;
