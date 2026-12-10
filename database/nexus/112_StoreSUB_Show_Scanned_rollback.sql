-- ============================================================================
-- 112_StoreSUB_Show_Scanned_rollback.sql : hide again the STORE-SUB rows script 112 showed (from Nexus.PartStocks_Bak112)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID(N'Nexus.PartStocks_Bak112', N'U') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus with Nexus.PartStocks_Bak112 present - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
UPDATE ps SET IsShow = 0 FROM Nexus.PartStocks ps
WHERE ps.IsShow = 1 AND EXISTS (SELECT 1 FROM Nexus.PartStocks_Bak112 b WHERE b.PartID = ps.PartID AND b.StockID = ps.StockID);
SELECT Hidden = @@ROWCOUNT;
GO
SET NOEXEC OFF;
