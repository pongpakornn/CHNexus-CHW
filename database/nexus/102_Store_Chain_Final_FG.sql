-- ============================================================================
-- 102_Store_Chain_Final_FG.sql : LINE-SIDE STORE -> FINAL -> STORE FG  (CHR-Nexus only)
--   นนท์ 2026-11-30: "เพิ่ม Final ได้ด้วย ... อยู่หลังจาก Store Side Line ... ครบจบที่ StoreFG"
--   Master.LineSideStores gets 2 new columns (existing rows stay LINE-SIDE stores, nothing else changes):
--     StoreType   LINESIDE / FINAL / FG  (default LINESIDE)
--     NextStoreID the next point: LINE-SIDE -> FINAL, FINAL -> STORE FG, STORE FG = end
--   Safe to re-run. Rollback: 102_Store_Chain_Final_FG_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR OBJECT_ID(N'Master.LineSideStores', N'U') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database after 74_Master_Zones_Workstations.sql - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'Master.LineSideStores', N'StoreType') IS NULL
    ALTER TABLE Master.LineSideStores ADD StoreType NVARCHAR(10) NOT NULL
        CONSTRAINT DF_LineSideStores_Type DEFAULT (N'LINESIDE')
        CONSTRAINT CK_LineSideStores_Type CHECK (StoreType IN (N'LINESIDE', N'FINAL', N'FG'));
GO
IF COL_LENGTH(N'Master.LineSideStores', N'NextStoreID') IS NULL
    ALTER TABLE Master.LineSideStores ADD NextStoreID INT NULL
        CONSTRAINT FK_LineSideStores_Next REFERENCES Master.LineSideStores (StoreID);
GO
SELECT StoreType, COUNT(1) AS Rows FROM Master.LineSideStores GROUP BY StoreType;
GO
SET NOEXEC OFF;
GO
