-- ============================================================================
-- 128a_Kanban_Problem_Reasons_Schema.sql : schema-only twin of 128 for NON-CHR databases (CHW / CHR-Nexus-Test)
--   Why: 128 seeds ~220 CHR downtime reasons and is locked to DB 'CHR-Nexus'. Other companies must get the EMPTY structure only;
--   they enter their own reasons in MASTER > PROBLEMS. This file = the DDL of 128 (table + ReasonID columns), NO INSERT/UPDATE/MERGE.
--   Same objects, same names, same guards as 128 -> run on CHR-Nexus after 128 = no-op; running 128 later is unaffected.
--   Run order (Test): 128a -> 133 -> 136.  Rollback: 128a_Kanban_Problem_Reasons_Schema_rollback.sql (refuses if data exists)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR OBJECT_ID(N'Kanban.PointState', N'U') IS NULL
   OR OBJECT_ID(N'Kanban.CardMoves', N'U') IS NULL OR OBJECT_ID(N'Kanban.WorkLogs', N'U') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database after 120 - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'Kanban.ProblemReasons', N'U') IS NULL
    CREATE TABLE Kanban.ProblemReasons
    (
        ReasonID   INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_ProblemReasons PRIMARY KEY,
        GroupCode  NVARCHAR(30)  NOT NULL,
        GroupSort  INT           NOT NULL,
        Reason     NVARCHAR(200) NOT NULL,
        SortOrder  INT           NOT NULL,
        IsActive   BIT           NOT NULL CONSTRAINT DF_ProblemReasons_Active DEFAULT (1),
        CreatedAt  DATETIME      NOT NULL CONSTRAINT DF_ProblemReasons_At DEFAULT (GETDATE()),
        CONSTRAINT UQ_ProblemReasons UNIQUE (GroupCode, Reason)
    );
GO
IF COL_LENGTH(N'Kanban.CardMoves', N'ReasonID') IS NULL ALTER TABLE Kanban.CardMoves ADD ReasonID INT NULL;
IF COL_LENGTH(N'Kanban.WorkLogs', N'ReasonID') IS NULL ALTER TABLE Kanban.WorkLogs ADD ReasonID INT NULL;
IF COL_LENGTH(N'Kanban.PointState', N'ReasonID') IS NULL ALTER TABLE Kanban.PointState ADD ReasonID INT NULL;
GO
PRINT N'128a done: Kanban.ProblemReasons (empty structure) + ReasonID columns';
GO
SET NOEXEC OFF;
GO
