-- ============================================================================
-- 168_Mcs_Foundation_rollback.sql : drops only the MCS tables script 168 created (CHR-Nexus only)
--   Safe to re-run. Data in MCS.Materials / MaterialUses / Settings (imported or typed) is lost on rollback.
--   Schema MCS is dropped only when it is empty.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus'
BEGIN RAISERROR(N'Run on CHR-Nexus - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'MCS.MaterialUses', N'U') IS NOT NULL DROP TABLE MCS.MaterialUses;
IF OBJECT_ID(N'MCS.Materials', N'U') IS NOT NULL DROP TABLE MCS.Materials;
IF OBJECT_ID(N'MCS.Settings', N'U') IS NOT NULL DROP TABLE MCS.Settings;
IF SCHEMA_ID(N'MCS') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sys.objects WHERE schema_id = SCHEMA_ID(N'MCS'))
    EXEC (N'DROP SCHEMA MCS');
GO
PRINT N'168 rolled back';
GO
SET NOEXEC OFF;
GO
