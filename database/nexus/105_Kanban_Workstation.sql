-- ============================================================================
-- 105_Kanban_Workstation.sql : KANBAN > WORKSTATION (shop-floor station screen)  (CHR-Nexus only)
--   PLAN-workstation.md: one station = one step (OrderSteps.Seq) of a production order.
--   3 new tables, nothing existing changes:
--     Kanban.StationState  current mode per (OrderID, StepSeq): IDLE / RUN / BREAK / REPAIR / CHANGEOVER since ModeSince
--     Kanban.WorkLogs      seconds spent per mode (RUN rows carry the CardID that was moved, REPAIR rows the reason)
--     Kanban.CardMoves     every UPDATE FG / NG (card moved past a step)
--   Deleting an order removes its rows too (ON DELETE CASCADE, like OrderSteps / Cards).
--   Safe to re-run. Rollback: 105_Kanban_Workstation_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR OBJECT_ID(N'Kanban.Cards', N'U') IS NULL OR OBJECT_ID(N'Kanban.OrderSteps', N'U') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database after 72_Mfg_Kanban.sql - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'Kanban.StationState', N'U') IS NULL
    CREATE TABLE Kanban.StationState
    (
        OrderID   INT           NOT NULL CONSTRAINT FK_StationState_Order REFERENCES Kanban.Orders (OrderID) ON DELETE CASCADE,
        StepSeq   INT           NOT NULL CONSTRAINT CK_StationState_Step CHECK (StepSeq >= 1),
        Mode      NVARCHAR(12)  NOT NULL CONSTRAINT DF_StationState_Mode DEFAULT (N'IDLE')
                                CONSTRAINT CK_StationState_Mode CHECK (Mode IN (N'IDLE', N'RUN', N'BREAK', N'REPAIR', N'CHANGEOVER')),
        ModeSince DATETIME      NOT NULL CONSTRAINT DF_StationState_Since DEFAULT (GETDATE()),
        Reason    NVARCHAR(200) NULL,
        UpdatedBy NVARCHAR(50)  NULL,
        CONSTRAINT PK_StationState PRIMARY KEY (OrderID, StepSeq)
    );
GO
IF OBJECT_ID(N'Kanban.WorkLogs', N'U') IS NULL
    CREATE TABLE Kanban.WorkLogs
    (
        LogID     INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_WorkLogs PRIMARY KEY,
        OrderID   INT           NOT NULL CONSTRAINT FK_WorkLogs_Order REFERENCES Kanban.Orders (OrderID) ON DELETE CASCADE,
        StepSeq   INT           NOT NULL,
        Kind      NVARCHAR(12)  NOT NULL CONSTRAINT CK_WorkLogs_Kind CHECK (Kind IN (N'RUN', N'BREAK', N'REPAIR', N'CHANGEOVER', N'IDLE')),
        Seconds   INT           NOT NULL CONSTRAINT CK_WorkLogs_Seconds CHECK (Seconds >= 0),
        CardID    INT           NULL,
        Reason    NVARCHAR(200) NULL,
        CreatedBy NVARCHAR(50)  NULL,
        CreatedAt DATETIME      NOT NULL CONSTRAINT DF_WorkLogs_At DEFAULT (GETDATE())
    );
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_WorkLogs_Step' AND object_id = OBJECT_ID(N'Kanban.WorkLogs'))
    CREATE INDEX IX_WorkLogs_Step ON Kanban.WorkLogs (OrderID, StepSeq) INCLUDE (Kind, Seconds);
GO
-- CardID has no FK: Cards already cascade from Orders (a 2nd cascade path is not allowed)
IF OBJECT_ID(N'Kanban.CardMoves', N'U') IS NULL
    CREATE TABLE Kanban.CardMoves
    (
        MoveID    INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_CardMoves PRIMARY KEY,
        CardID    INT           NOT NULL,
        OrderID   INT           NOT NULL CONSTRAINT FK_CardMoves_Order REFERENCES Kanban.Orders (OrderID) ON DELETE CASCADE,
        StepSeq   INT           NOT NULL,
        Result    NVARCHAR(2)   NOT NULL CONSTRAINT CK_CardMoves_Result CHECK (Result IN (N'FG', N'NG')),
        CreatedBy NVARCHAR(50)  NULL,
        CreatedAt DATETIME      NOT NULL CONSTRAINT DF_CardMoves_At DEFAULT (GETDATE())
    );
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_CardMoves_Step' AND object_id = OBJECT_ID(N'Kanban.CardMoves'))
    CREATE INDEX IX_CardMoves_Step ON Kanban.CardMoves (OrderID, StepSeq) INCLUDE (Result);
GO
SELECT N'Kanban.StationState' AS TableName, COUNT(1) AS Rows FROM Kanban.StationState
UNION ALL SELECT N'Kanban.WorkLogs', COUNT(1) FROM Kanban.WorkLogs
UNION ALL SELECT N'Kanban.CardMoves', COUNT(1) FROM Kanban.CardMoves;
GO
SET NOEXEC OFF;
GO
