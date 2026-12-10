-- ============================================================================
-- 117_Kanban_Types.sql : KANBAN TYPE  (CHR-Nexus only)
--   นนท์ 2026-12-03 (PLAN-production-floor.md S2): every Kanban is สั่งผลิต (PRODUCTION) or สั่งเบิก (WITHDRAWAL)
--   1) lookup Kanban.KanbanTypes (Code PK, NameTh, SortOrder, IsActive) seeded PRODUCTION / WITHDRAWAL
--   2) Kanban.Kanbans.KanbanType (FK, default PRODUCTION -> existing Kanbans become PRODUCTION)
--   Add-only, safe to re-run. Rollback: 117_Kanban_Types_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR OBJECT_ID(N'Kanban.Kanbans', N'U') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database after 72_Mfg_Kanban.sql - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'Kanban.KanbanTypes', N'U') IS NULL
    CREATE TABLE Kanban.KanbanTypes
    (
        Code      NVARCHAR(20)  NOT NULL CONSTRAINT PK_KanbanTypes PRIMARY KEY,
        NameTh    NVARCHAR(100) NOT NULL,
        SortOrder INT           NOT NULL CONSTRAINT DF_KanbanTypes_Sort DEFAULT (0),
        IsActive  BIT           NOT NULL CONSTRAINT DF_KanbanTypes_Active DEFAULT (1)
    );
GO
INSERT Kanban.KanbanTypes (Code, NameTh, SortOrder)
SELECT v.Code, v.NameTh, v.SortOrder FROM (VALUES (N'PRODUCTION', N'สั่งผลิต', 10), (N'WITHDRAWAL', N'สั่งเบิก', 20)) v (Code, NameTh, SortOrder)
WHERE NOT EXISTS (SELECT 1 FROM Kanban.KanbanTypes t WHERE t.Code = v.Code);
GO
IF COL_LENGTH(N'Kanban.Kanbans', N'KanbanType') IS NULL
    ALTER TABLE Kanban.Kanbans ADD KanbanType NVARCHAR(20) NOT NULL
        CONSTRAINT DF_Kanbans_Type DEFAULT (N'PRODUCTION')
        CONSTRAINT FK_Kanbans_Type REFERENCES Kanban.KanbanTypes (Code);
GO
SELECT t.Code, t.NameTh, (SELECT COUNT(1) FROM Kanban.Kanbans k WHERE k.KanbanType = t.Code) AS Kanbans FROM Kanban.KanbanTypes t ORDER BY t.SortOrder;
GO
SET NOEXEC OFF;
GO
