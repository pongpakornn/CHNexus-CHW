-- ============================================================================
-- 106_Mifc_rollback.sql : undo 106  (CHR-Nexus only)
--   Drops Mifc.Tools / ChartHistories / Charts and schema Mifc. Every chart, its history and tool override is LOST
--   (image files in the "MIFC Tools" folder stay on disk). Back the tables up first if the data is needed.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'Mifc.Tools', N'U') IS NOT NULL DROP TABLE Mifc.Tools;
GO
IF OBJECT_ID(N'Mifc.ChartHistories', N'U') IS NOT NULL DROP TABLE Mifc.ChartHistories;
GO
IF OBJECT_ID(N'Mifc.Charts', N'U') IS NOT NULL DROP TABLE Mifc.Charts;
GO
IF SCHEMA_ID(N'Mifc') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sys.objects WHERE schema_id = SCHEMA_ID(N'Mifc'))
    EXEC (N'DROP SCHEMA Mifc');
GO
SET NOEXEC OFF;
GO
