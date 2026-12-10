-- ============================================================================
-- 111_Remove_Dup_PartB_B229-00004_rollback.sql : restore PartID 14919 from Nexus.Parts_Bak111 / PartStocks_Bak111
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID(N'Nexus.Parts_Bak111', N'U') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus with Nexus.Parts_Bak111 present - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF EXISTS (SELECT 1 FROM Nexus.Parts WHERE PartID = 14919)
BEGIN SELECT Result = N'PartID 14919 already exists - nothing changed'; SET NOEXEC ON; END
GO
DECLARE @pc NVARCHAR(MAX) = (SELECT STRING_AGG(QUOTENAME(name), ', ') FROM sys.columns WHERE object_id = OBJECT_ID(N'Nexus.Parts') AND is_computed = 0);
DECLARE @sc NVARCHAR(MAX) = (SELECT STRING_AGG(QUOTENAME(name), ', ') FROM sys.columns WHERE object_id = OBJECT_ID(N'Nexus.PartStocks') AND is_computed = 0 AND is_identity = 0);
DECLARE @sql NVARCHAR(MAX) = N'BEGIN TRAN;
SET IDENTITY_INSERT Nexus.Parts ON;
INSERT INTO Nexus.Parts (' + @pc + N') SELECT ' + @pc + N' FROM Nexus.Parts_Bak111;
SET IDENTITY_INSERT Nexus.Parts OFF;
INSERT INTO Nexus.PartStocks (' + @sc + N') SELECT ' + @sc + N' FROM Nexus.PartStocks_Bak111;
COMMIT;';
EXEC sp_executesql @sql;
SELECT PartID, PartCode, PartB FROM Nexus.Parts WHERE PartB = N'B229-00004';
GO
SET NOEXEC OFF;
