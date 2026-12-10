-- ============================================================================
-- 120_Station_Login_Box_Count.sql : STATION LOGIN + operator card scan (S5) · box counting per card + step (S7)  (CHR-Nexus only)
--   PLAN-production-floor.md S5 / S7 · add-only: new tables + new nullable / defaulted columns, no existing value changes.
--     Kanban.StationAccounts  one Nexus user account per point (zone workstation / FINAL) -> the หน้างาน screen is locked to it
--     Kanban.StationSessions  operator shift on a point (employee card scan) · LogoutAt NULL = still working
--     Kanban.PointState       current mode per point (IDLE / RUN / BREAK / REPAIR / CHANGEOVER) + card being worked
--     Kanban.CardStepPcs      pcs counter per card + step (FG fills the box up to Orders.PerBox, NG counted apart)
--     Kanban.Cards.Released   1 = may be worked at its current step · 0 = complete at the previous step, waits (buffer) for สั่งผลิต
--                             existing cards default 1 (they keep working as today)
--     Kanban.WorkLogs / CardMoves + PointCode, OperatorID, StationUserID · CardMoves + ReqKey (idempotent UPDATE on double-click)
--   Nexus.Permissions is NOT touched (MFG_KANBAN_ASSIGN is registered in code).
--   Safe to re-run. Rollback: 120_Station_Login_Box_Count_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR OBJECT_ID(N'Kanban.Cards', N'U') IS NULL OR OBJECT_ID(N'Kanban.WorkLogs', N'U') IS NULL OR OBJECT_ID(N'Kanban.CardMoves', N'U') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database after 72 / 105 - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'Kanban.StationAccounts', N'U') IS NULL
    CREATE TABLE Kanban.StationAccounts
    (
        UserID    NVARCHAR(50)  NOT NULL CONSTRAINT PK_StationAccounts PRIMARY KEY,
        PointCode NVARCHAR(100) NOT NULL CONSTRAINT UX_StationAccounts_Point UNIQUE,
        Zone      NVARCHAR(50)  NOT NULL,
        UpdatedBy NVARCHAR(50)  NULL,
        UpdatedAt DATETIME      NOT NULL CONSTRAINT DF_StationAccounts_At DEFAULT (GETDATE())
    );
GO
IF OBJECT_ID(N'Kanban.StationSessions', N'U') IS NULL
    CREATE TABLE Kanban.StationSessions
    (
        SessionID      INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_StationSessions PRIMARY KEY,
        PointCode      NVARCHAR(100) NOT NULL,
        Zone           NVARCHAR(50)  NULL,
        OperatorUserID NVARCHAR(50)  NOT NULL,
        StationUserID  NVARCHAR(50)  NOT NULL,
        LoginAt        DATETIME      NOT NULL CONSTRAINT DF_StationSessions_Login DEFAULT (GETDATE()),
        LogoutAt       DATETIME      NULL
    );
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_StationSessions_Point' AND object_id = OBJECT_ID(N'Kanban.StationSessions'))
    CREATE INDEX IX_StationSessions_Point ON Kanban.StationSessions (PointCode, StationUserID) INCLUDE (OperatorUserID, LoginAt, LogoutAt);
GO
IF OBJECT_ID(N'Kanban.PointState', N'U') IS NULL
    CREATE TABLE Kanban.PointState
    (
        PointCode NVARCHAR(100) NOT NULL CONSTRAINT PK_PointState PRIMARY KEY,
        Mode      NVARCHAR(12)  NOT NULL CONSTRAINT DF_PointState_Mode DEFAULT (N'IDLE')
                                CONSTRAINT CK_PointState_Mode CHECK (Mode IN (N'IDLE', N'RUN', N'BREAK', N'REPAIR', N'CHANGEOVER')),
        ModeSince DATETIME      NOT NULL CONSTRAINT DF_PointState_Since DEFAULT (GETDATE()),
        Reason    NVARCHAR(200) NULL,
        CardID    INT           NULL,
        OrderID   INT           NULL,
        StepSeq   INT           NULL,
        UpdatedBy NVARCHAR(50)  NULL
    );
GO
-- CardID has no FK (Cards already cascade from Orders - a 2nd cascade path is not allowed)
IF OBJECT_ID(N'Kanban.CardStepPcs', N'U') IS NULL
    CREATE TABLE Kanban.CardStepPcs
    (
        CardID      INT           NOT NULL,
        StepSeq     INT           NOT NULL CONSTRAINT CK_CardStepPcs_Step CHECK (StepSeq >= 1),
        OrderID     INT           NOT NULL CONSTRAINT FK_CardStepPcs_Order REFERENCES Kanban.Orders (OrderID) ON DELETE CASCADE,
        PointCode   NVARCHAR(100) NULL,
        FgPcs       INT           NOT NULL CONSTRAINT DF_CardStepPcs_Fg DEFAULT (0) CONSTRAINT CK_CardStepPcs_Fg CHECK (FgPcs >= 0),
        NgPcs       INT           NOT NULL CONSTRAINT DF_CardStepPcs_Ng DEFAULT (0) CONSTRAINT CK_CardStepPcs_Ng CHECK (NgPcs >= 0),
        CompletedAt DATETIME      NULL,
        UpdatedAt   DATETIME      NOT NULL CONSTRAINT DF_CardStepPcs_At DEFAULT (GETDATE()),
        CONSTRAINT PK_CardStepPcs PRIMARY KEY (CardID, StepSeq)
    );
GO
IF COL_LENGTH(N'Kanban.Cards', N'Released') IS NULL
    ALTER TABLE Kanban.Cards ADD Released BIT NOT NULL CONSTRAINT DF_Cards_Released DEFAULT (1);
GO
IF COL_LENGTH(N'Kanban.WorkLogs', N'PointCode') IS NULL
    ALTER TABLE Kanban.WorkLogs ADD PointCode NVARCHAR(100) NULL, OperatorID NVARCHAR(50) NULL, StationUserID NVARCHAR(50) NULL;
GO
IF COL_LENGTH(N'Kanban.CardMoves', N'PointCode') IS NULL
    ALTER TABLE Kanban.CardMoves ADD PointCode NVARCHAR(100) NULL, OperatorID NVARCHAR(50) NULL, StationUserID NVARCHAR(50) NULL, ReqKey UNIQUEIDENTIFIER NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_WorkLogs_Point' AND object_id = OBJECT_ID(N'Kanban.WorkLogs'))
    CREATE INDEX IX_WorkLogs_Point ON Kanban.WorkLogs (PointCode, CreatedAt) INCLUDE (Kind, Seconds);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_CardMoves_Point' AND object_id = OBJECT_ID(N'Kanban.CardMoves'))
    CREATE INDEX IX_CardMoves_Point ON Kanban.CardMoves (PointCode, CreatedAt) INCLUDE (Result);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_CardMoves_ReqKey' AND object_id = OBJECT_ID(N'Kanban.CardMoves'))
    CREATE INDEX IX_CardMoves_ReqKey ON Kanban.CardMoves (ReqKey);
GO
SELECT N'Kanban.StationAccounts' AS TableName, COUNT(1) AS Rows FROM Kanban.StationAccounts
UNION ALL SELECT N'Kanban.StationSessions', COUNT(1) FROM Kanban.StationSessions
UNION ALL SELECT N'Kanban.PointState', COUNT(1) FROM Kanban.PointState
UNION ALL SELECT N'Kanban.CardStepPcs', COUNT(1) FROM Kanban.CardStepPcs
UNION ALL SELECT N'Kanban.Cards (Released = 1)', COUNT(1) FROM Kanban.Cards WHERE Released = 1;
GO
SET NOEXEC OFF;
GO
