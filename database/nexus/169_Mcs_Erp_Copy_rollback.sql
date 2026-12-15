-- ============================================================================
-- 169_Mcs_Erp_Copy_rollback.sql : drops the 4 MCS.Erp* copy tables of script 169 and the Settings keys it added (CHR-Nexus only)
--   Safe to re-run. The ERP copy is rebuilt by the next sync after re-running 169. ERP .10 is never touched.
--   Settings keys are deleted only while still unchanged by a user (UpdatedBy IS NULL).
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus'
BEGIN RAISERROR(N'Run on CHR-Nexus - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'MCS.ErpPoLines', N'U') IS NOT NULL DROP TABLE MCS.ErpPoLines;
IF OBJECT_ID(N'MCS.ErpPrices', N'U') IS NOT NULL DROP TABLE MCS.ErpPrices;
IF OBJECT_ID(N'MCS.ErpBalances', N'U') IS NOT NULL DROP TABLE MCS.ErpBalances;
IF OBJECT_ID(N'MCS.ErpMoves', N'U') IS NOT NULL DROP TABLE MCS.ErpMoves;
IF OBJECT_ID(N'MCS.Settings', N'U') IS NOT NULL
    DELETE MCS.Settings WHERE CreatedBy = N'script169' AND UpdatedBy IS NULL;
GO
PRINT N'169 rolled back';
GO
SET NOEXEC OFF;
GO
