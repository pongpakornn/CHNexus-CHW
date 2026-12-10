-- ============================================================================
-- 154_Edp_Fix_Times_20261210_rollback.sql : put back the EDP card times saved by 154_Edp_Fix_Times_20261210.sql  (CHR-Nexus only)
--   Restores EDP.PlanCards.TIME_START / TIME_END from EDP.PlanCards_Bak154 (ROUND_ID was not changed; backup table is kept). Safe to re-run.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID(N'EDP.PlanCards_Bak154', N'U') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus after 154_Edp_Fix_Times_20261210.sql - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
UPDATE D SET TIME_START = b.TIME_START, TIME_END = b.TIME_END FROM EDP.PlanCards D JOIN EDP.PlanCards_Bak154 b ON b.PLD_ID = D.PLD_ID;
PRINT CONCAT(N'restored ', @@ROWCOUNT);
GO
SET NOEXEC OFF;
GO
