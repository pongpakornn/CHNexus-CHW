-- ============================================================================
-- 129_Kanban_Fg_Accum.sql : KANBAN สะสมยอด from STORE-FG scans + CLEAR marker  (CHR-Nexus only)
--   every OUT scan at STORE-FG adds its qty to EVERY Kanban whose PART A = the scanned part's PART A (นนท์ 2026-12-04)
--   Kanban.Scans.Source      : NULL = manual ADD (as before) · 'SCAN' = added by a STORE-FG OUT scan
--   Kanban.Scans.ScanTransactionID : the Nexus.ScanTransactions row that added it (one row per Kanban per scan)
--   Kanban.AccClears (new)   : CLEAR = a marker row holding the total at that moment (history rows are never deleted)
--                              accumulated = SUM(Scans) - SUM(Receipts) - SUM(AccClears)
--   add-only · no backfill (old FG OUT scans match no Kanban) · safe to re-run. Rollback: 129_Kanban_Fg_Accum_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR OBJECT_ID(N'Kanban.Scans', N'U') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database after 72 - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'Kanban.Scans', N'Source') IS NULL
    ALTER TABLE Kanban.Scans ADD Source VARCHAR(10) NULL CONSTRAINT CK_Scans_Source CHECK (Source IN ('SCAN'));
IF COL_LENGTH(N'Kanban.Scans', N'ScanTransactionID') IS NULL
    ALTER TABLE Kanban.Scans ADD ScanTransactionID INT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Scans_ScanTx' AND object_id = OBJECT_ID(N'Kanban.Scans'))
    CREATE INDEX IX_Scans_ScanTx ON Kanban.Scans (ScanTransactionID, KanbanID);
GO
IF OBJECT_ID(N'Kanban.AccClears', N'U') IS NULL
    CREATE TABLE Kanban.AccClears
    (
        ClearID   INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_AccClears PRIMARY KEY,
        KanbanID  INT          NOT NULL CONSTRAINT FK_AccClears_Kanban REFERENCES Kanban.Kanbans (KanbanID) ON DELETE CASCADE,
        Qty       INT          NOT NULL,   -- accumulated total removed by this CLEAR
        ClearedBy NVARCHAR(50) NULL,
        ClearedAt DATETIME     NOT NULL CONSTRAINT DF_AccClears_At DEFAULT (GETDATE())
    );
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_AccClears_Kanban')
    CREATE INDEX IX_AccClears_Kanban ON Kanban.AccClears (KanbanID) INCLUDE (Qty, ClearedAt);
GO
PRINT N'Scans.Source      ' + CASE WHEN COL_LENGTH(N'Kanban.Scans', N'Source') IS NULL THEN N'MISSING' ELSE N'ok' END;
PRINT N'Scans.ScanTx      ' + CASE WHEN COL_LENGTH(N'Kanban.Scans', N'ScanTransactionID') IS NULL THEN N'MISSING' ELSE N'ok' END;
DECLARE @clr INT = (SELECT COUNT(1) FROM Kanban.AccClears), @scn INT = (SELECT COUNT(1) FROM Kanban.Scans);
PRINT N'AccClears rows    ' + CAST(@clr AS NVARCHAR(20));
PRINT N'Scans rows        ' + CAST(@scn AS NVARCHAR(20));
GO
SET NOEXEC OFF;
GO
