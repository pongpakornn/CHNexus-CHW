/* ============================================================================
   CHR-Nexus 134: clear the MANUFACTURING test runs again (นนท์ asked 2026-12-06: "ล้าง ... เหลือ Kanban Management เอาไว้")
   Kanban run data: Orders, Cards, CardMoves, CardStepPcs, OrderSteps, WorkLogs, StationState, StationSessions, PointState,
   Receipts, Scans, AccClears. KEPT: Kanbans, FlowSteps, Formulas, KanbanTypes, Rules, StationAccounts, ProblemReasons.
   Every row is copied first to Kanban.<Table>_Bak134 (rollback: 134_Clear_Mfg_Test_Runs_rollback.sql).
   ONE-TIME: a second run stops (backup tables exist).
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
IF OBJECT_ID(N'Kanban.Cards_Bak134') IS NOT NULL
BEGIN
    RAISERROR(N'134 already ran (backup tables exist). It deletes ALL Kanban run data - do not run it on real production data.', 16, 1);
    RETURN;
END;

BEGIN TRAN;

-- 1) Kanban runs: backup (once) then delete, children first
DECLARE @t SYSNAME, @sql NVARCHAR(MAX), @n INT;
DECLARE c CURSOR LOCAL FAST_FORWARD FOR
    SELECT v FROM (VALUES (1, N'CardStepPcs'), (2, N'StationState'), (3, N'WorkLogs'), (4, N'CardMoves'), (5, N'Cards'), (6, N'OrderSteps'),
                          (7, N'Receipts'), (8, N'Orders'), (9, N'Scans'), (10, N'AccClears'), (11, N'StationSessions'), (12, N'PointState')) x(o, v)
    WHERE OBJECT_ID(N'Kanban.' + v) IS NOT NULL ORDER BY o;
OPEN c; FETCH NEXT FROM c INTO @t;
WHILE @@FETCH_STATUS = 0
BEGIN
    SET @sql = CASE WHEN OBJECT_ID(N'Kanban.' + @t + N'_Bak134') IS NULL
                    THEN N'SELECT * INTO Kanban.' + QUOTENAME(@t + N'_Bak134') + N' FROM Kanban.' + QUOTENAME(@t) + N';'
                    ELSE N'INSERT INTO Kanban.' + QUOTENAME(@t + N'_Bak134') + N' SELECT * FROM Kanban.' + QUOTENAME(@t) + N' EXCEPT SELECT * FROM Kanban.' + QUOTENAME(@t + N'_Bak134') + N';' END
             + N' DELETE FROM Kanban.' + QUOTENAME(@t) + N'; SET @n = @@ROWCOUNT;';
    EXEC sp_executesql @sql, N'@n INT OUTPUT', @n OUTPUT;
    PRINT @t + N' deleted ' + CAST(@n AS NVARCHAR(20));
    FETCH NEXT FROM c INTO @t;
END;
CLOSE c; DEALLOCATE c;

INSERT INTO Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate, ComputerName)
VALUES (N'2124', N'KANBAN_CLEAR_TEST', N'Script 134: Manufacturing test runs cleared, Kanban Management kept (backup *_Bak134)', N'134', GETDATE(), N'SCRIPT');

COMMIT;
PRINT N'134 done';
