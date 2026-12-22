-- ============================================================================
-- 102_Store_Chain_Final_FG_rollback.sql : undo 102  (CHR-Nexus only)
--   Stops if FINAL / STORE FG rows exist (delete them on the ZONE & WORKSTATION page first), then drops the 2 columns.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'Master.LineSideStores', N'StoreType') IS NOT NULL
   AND EXISTS (SELECT 1 FROM Master.LineSideStores WHERE StoreType <> N'LINESIDE')
BEGIN RAISERROR(N'FINAL / STORE FG rows still exist - delete them first. Nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'Master.LineSideStores', N'NextStoreID') IS NOT NULL
BEGIN
    ALTER TABLE Master.LineSideStores DROP CONSTRAINT FK_LineSideStores_Next;
    ALTER TABLE Master.LineSideStores DROP COLUMN NextStoreID;
END
GO
IF COL_LENGTH(N'Master.LineSideStores', N'StoreType') IS NOT NULL
BEGIN
    ALTER TABLE Master.LineSideStores DROP CONSTRAINT CK_LineSideStores_Type;
    ALTER TABLE Master.LineSideStores DROP CONSTRAINT DF_LineSideStores_Type;
    ALTER TABLE Master.LineSideStores DROP COLUMN StoreType;
END
GO
SET NOEXEC OFF;
GO
