/* ============================================================================
   CHR-Nexus 125: clear the Kanban TEST runs before the shop-floor test (นนท์ 2026-12-03)
   Deletes run data only: Orders, Cards, CardMoves, CardStepPcs, OrderSteps, WorkLogs, StationState,
   StationSessions, PointState, Receipts, Scans. Master data stays: Kanbans, FlowSteps, Formulas, KanbanTypes, Rules, StationAccounts.
   No stock is touched (Kanban runs never write Nexus.PartStocks / ScanTransactions).
   Every deleted row is copied first to Kanban.<Table>_Bak125 (rollback: 125_Kanban_Clear_Test_Runs_rollback.sql).
   Re-runnable: backups are made only once; a second run deletes whatever new runs exist again (keeps the first backup).
   ============================================================================ */
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET XACT_ABORT ON;
SET NOCOUNT ON;
IF DB_NAME() <> N'CHR-Nexus'
BEGIN
    RAISERROR(N'Run this script on the CHR-Nexus database only.', 16, 1);
    RETURN;
END;

BEGIN TRAN;

IF OBJECT_ID(N'Kanban.Orders_Bak125') IS NULL
BEGIN
    SELECT * INTO Kanban.Orders_Bak125          FROM Kanban.Orders;
    SELECT * INTO Kanban.Cards_Bak125           FROM Kanban.Cards;
    SELECT * INTO Kanban.CardMoves_Bak125       FROM Kanban.CardMoves;
    SELECT * INTO Kanban.CardStepPcs_Bak125     FROM Kanban.CardStepPcs;
    SELECT * INTO Kanban.OrderSteps_Bak125      FROM Kanban.OrderSteps;
    SELECT * INTO Kanban.WorkLogs_Bak125        FROM Kanban.WorkLogs;
    SELECT * INTO Kanban.StationState_Bak125    FROM Kanban.StationState;
    SELECT * INTO Kanban.StationSessions_Bak125 FROM Kanban.StationSessions;
    SELECT * INTO Kanban.PointState_Bak125      FROM Kanban.PointState;
    SELECT * INTO Kanban.Receipts_Bak125        FROM Kanban.Receipts;
    SELECT * INTO Kanban.Scans_Bak125           FROM Kanban.Scans;
END;

-- children first (FK order)
DELETE FROM Kanban.CardStepPcs;     PRINT N'CardStepPcs     deleted ' + CAST(@@ROWCOUNT AS NVARCHAR(20));
DELETE FROM Kanban.StationState;    PRINT N'StationState    deleted ' + CAST(@@ROWCOUNT AS NVARCHAR(20));
DELETE FROM Kanban.WorkLogs;        PRINT N'WorkLogs        deleted ' + CAST(@@ROWCOUNT AS NVARCHAR(20));
DELETE FROM Kanban.CardMoves;       PRINT N'CardMoves       deleted ' + CAST(@@ROWCOUNT AS NVARCHAR(20));
DELETE FROM Kanban.Cards;           PRINT N'Cards           deleted ' + CAST(@@ROWCOUNT AS NVARCHAR(20));
DELETE FROM Kanban.OrderSteps;      PRINT N'OrderSteps      deleted ' + CAST(@@ROWCOUNT AS NVARCHAR(20));
DELETE FROM Kanban.Receipts;        PRINT N'Receipts        deleted ' + CAST(@@ROWCOUNT AS NVARCHAR(20));
DELETE FROM Kanban.Orders;          PRINT N'Orders          deleted ' + CAST(@@ROWCOUNT AS NVARCHAR(20));
DELETE FROM Kanban.Scans;           PRINT N'Scans           deleted ' + CAST(@@ROWCOUNT AS NVARCHAR(20));
DELETE FROM Kanban.StationSessions; PRINT N'StationSessions deleted ' + CAST(@@ROWCOUNT AS NVARCHAR(20));
DELETE FROM Kanban.PointState;      PRINT N'PointState      deleted ' + CAST(@@ROWCOUNT AS NVARCHAR(20));

INSERT INTO Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate, ComputerName)
VALUES (N'2124', N'KANBAN_CLEAR_TEST', N'Script 125: Kanban test runs cleared (backup Kanban.*_Bak125)', N'125', GETDATE(), N'SCRIPT');

COMMIT;
PRINT N'125 done';
