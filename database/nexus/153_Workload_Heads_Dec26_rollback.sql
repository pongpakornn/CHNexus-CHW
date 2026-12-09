/* Rollback 153: remove the 12/2026 WORKLOAD CURRENT rows added by script 153 (only rows still stamped SCRIPT153) */
SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET XACT_ABORT ON; SET NOCOUNT ON;
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run this script on the CHR-Nexus database only.', 16, 1); RETURN; END;
DELETE FROM ProductionPlan.WorkloadHeads WHERE MonthStart = '2026-12-01' AND UpdatedBy = 'SCRIPT153';
SELECT Removed = @@ROWCOUNT;
