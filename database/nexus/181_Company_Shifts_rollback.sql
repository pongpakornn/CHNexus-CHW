-- ============================================================================
-- 181_Company_Shifts_rollback.sql : drops the table script 181 created (CHR-Nexus only)
--   Safe to re-run. The shift hours set on the screen are LOST: the OEE dashboard falls back to 08-20 / 20-08. @Commit = 0 -> dry-run.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF UPPER(DB_NAME()) NOT LIKE N'CHR-NEXUS%' OR OBJECT_ID(N'Master.CompanyShifts', N'U') IS NULL
BEGIN PRINT N'181 rollback: nothing to do'; SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
SELECT ShiftCode, ShiftName, StartTime, EndTime, UpdatedBy, UpdatedDate FROM Master.CompanyShifts;   -- keep this output: the rows that are lost
BEGIN TRAN;
DROP TABLE Master.CompanyShifts;
IF @Commit = 1 BEGIN COMMIT; PRINT N'181 rolled back'; END
ELSE BEGIN ROLLBACK; PRINT N'181 rollback DRY-RUN - nothing was changed (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
