-- ============================================================================
-- 148_Panta_MasterCoil_rollback.sql : undo 148 (CHR-Nexus only)
--   removes PartStocks(STORE-PANTA) rows made by 148 (REMARK '148') while they are still empty (0 qty, no coil of that part in the stock),
--   then the parts made by 148 (Remark '148 PANTA from ERP') that are no longer used anywhere (no stock row / coil / scan),
--   then drops Nexus.Coils.LabelName (PRINT PICK LIST falls back to the part name). Used rows are kept and listed.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus'
BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
BEGIN TRAN;
    DELETE s FROM Nexus.PartStocks s
    WHERE s.StockID = 16 AND s.REMARK = N'148' AND s.Quantity = 0
      AND NOT EXISTS (SELECT 1 FROM Nexus.Coils c WHERE c.PartID = s.PartID AND c.StockID = 16);
    SELECT PantaRowsRemoved = @@ROWCOUNT;
    SELECT KeptInUse = p.PartCode FROM Nexus.PartStocks s JOIN Nexus.Parts p ON p.PartID = s.PartID WHERE s.StockID = 16 AND s.REMARK = N'148';

    DELETE p FROM Nexus.Parts p
    WHERE p.Remark = N'148 PANTA from ERP'
      AND NOT EXISTS (SELECT 1 FROM Nexus.PartStocks s WHERE s.PartID = p.PartID)
      AND NOT EXISTS (SELECT 1 FROM Nexus.Coils c WHERE c.PartID = p.PartID)
      AND NOT EXISTS (SELECT 1 FROM Nexus.ScanTransactions t WHERE t.PartID = p.PartID);
    SELECT PartsRemoved = @@ROWCOUNT;
COMMIT;
GO
IF COL_LENGTH('Nexus.Coils', 'LabelName') IS NOT NULL
    ALTER TABLE Nexus.Coils DROP COLUMN LabelName;
GO
SET NOEXEC OFF;
GO
