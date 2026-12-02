-- 114_Plan_Dec_PartB_Show_Images_rollback.sql : undo script 114 from its backup tables (CHR-Nexus only).
--   IsShow back to the old value; ImageFileName back to the old value only if it is still the one script 114 set.
--   Image files copied to <ImagesRoot>\STORE-SUB and \STORE-FG stay on disk (unused).
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'Nexus.PartStocks_Bak114', N'U') IS NULL BEGIN RAISERROR(N'No backup Nexus.PartStocks_Bak114 - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
BEGIN TRAN;
UPDATE ps SET IsShow = k.OldIsShow FROM Nexus.PartStocks ps JOIN Nexus.PartStocks_Bak114 k ON k.PartID = ps.PartID AND k.StockID = ps.StockID;
PRINT N'IsShow restored: ' + CAST(@@ROWCOUNT AS NVARCHAR(10));
UPDATE p SET ImageFileName = k.OldImageFileName FROM Nexus.Parts p JOIN Nexus.Parts_Bak114 k ON k.PartID = p.PartID WHERE p.ImageFileName = k.NewImageFileName;
PRINT N'Images restored: ' + CAST(@@ROWCOUNT AS NVARCHAR(10));
COMMIT;
GO
