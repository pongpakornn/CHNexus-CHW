-- ============================================================================
-- 149_Store_Sub_To_Wip.sql : rename stock code STORE-SUB -> STORE-WIP (นนท์ approved 2026-12-08, CIMS WPF retired)
--   Same as the app's own EDIT STOCK code rename (StockService: Stocks + Permissions SystemID in one transaction), plus the
--   places that keep the code as text: Stocks.SharePartsFrom lists, Kanban.FlowSteps.Point, Kanban.OrderSteps.Point, CHECK CK_FlowSteps_Point (STORE point list).
--   Not changed on purpose: image paths (STORE-SUB\STORE-SUB-NN.jpg stay valid), SystemLogs history, Bak_* tables.
--   Backup tables Nexus.Bak_Wip_*_20261208 (rows before). Re-run = no-op. Rollback: 149_Store_Sub_To_Wip_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus'
BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF EXISTS (SELECT 1 FROM Nexus.Stocks WHERE StockCode = 'STORE-WIP') AND EXISTS (SELECT 1 FROM Nexus.Stocks WHERE StockCode = 'STORE-SUB')
BEGIN RAISERROR(N'both STORE-SUB and STORE-WIP exist - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
BEGIN TRAN;
    IF OBJECT_ID('Nexus.Bak_Wip_Stocks_20261208') IS NULL
        SELECT StockID, StockCode, SharePartsFrom, BackupDate = GETDATE() INTO Nexus.Bak_Wip_Stocks_20261208
        FROM Nexus.Stocks WHERE StockCode = 'STORE-SUB' OR ',' + SharePartsFrom + ',' LIKE '%,STORE-SUB,%';
    IF OBJECT_ID('Nexus.Bak_Wip_Perms_20261208') IS NULL
        SELECT p.*, BackupDate = GETDATE() INTO Nexus.Bak_Wip_Perms_20261208 FROM Nexus.Permissions p WHERE p.SystemID = 'STORE-SUB';
    IF OBJECT_ID('Kanban.Bak_Wip_FlowSteps_20261208') IS NULL
        SELECT f.*, BackupDate = GETDATE() INTO Kanban.Bak_Wip_FlowSteps_20261208 FROM Kanban.FlowSteps f WHERE f.Point = 'STORE-SUB';
    IF OBJECT_ID('Kanban.Bak_Wip_OrderSteps_20261208') IS NULL
        SELECT o.*, BackupDate = GETDATE() INTO Kanban.Bak_Wip_OrderSteps_20261208 FROM Kanban.OrderSteps o WHERE o.Point = 'STORE-SUB';

    UPDATE Nexus.Stocks SET StockCode = 'STORE-WIP' WHERE StockCode = 'STORE-SUB';                       PRINT CONCAT('Stocks.StockCode      ', @@ROWCOUNT);
    UPDATE Nexus.Stocks SET SharePartsFrom = STUFF(REPLACE(',' + SharePartsFrom + ',', ',STORE-SUB,', ',STORE-WIP,'), 1, 1, '')
    WHERE ',' + SharePartsFrom + ',' LIKE '%,STORE-SUB,%';                                                PRINT CONCAT('Stocks.SharePartsFrom ', @@ROWCOUNT);
    UPDATE Nexus.Stocks SET SharePartsFrom = LEFT(SharePartsFrom, LEN(SharePartsFrom) - 1)
    WHERE SharePartsFrom LIKE '%,' AND StockID IN (SELECT StockID FROM Nexus.Bak_Wip_Stocks_20261208);
    UPDATE Nexus.Permissions SET SystemID = 'STORE-WIP' WHERE SystemID = 'STORE-SUB';                    PRINT CONCAT('Permissions.SystemID  ', @@ROWCOUNT);
    IF OBJECT_ID(N'Kanban.CK_FlowSteps_Point', N'C') IS NOT NULL ALTER TABLE Kanban.FlowSteps DROP CONSTRAINT CK_FlowSteps_Point;
    UPDATE Kanban.FlowSteps  SET Point = 'STORE-WIP' WHERE Point = 'STORE-SUB';                           PRINT CONCAT('Kanban.FlowSteps      ', @@ROWCOUNT);
    UPDATE Kanban.OrderSteps SET Point = 'STORE-WIP' WHERE Point = 'STORE-SUB';                           PRINT CONCAT('Kanban.OrderSteps     ', @@ROWCOUNT);
    ALTER TABLE Kanban.FlowSteps WITH CHECK ADD CONSTRAINT CK_FlowSteps_Point
        CHECK (Zone <> N'LINE-SIDE STORE' AND (Zone <> N'STORE' OR Point IN (N'STORE-FG', N'STORE-WIP')));
    IF EXISTS (SELECT 1 FROM Nexus.Stocks WHERE StockCode = 'STORE-WIP')
       AND NOT EXISTS (SELECT 1 FROM Nexus.SystemLogs WHERE ActionType = 'STOCK_RENAME' AND Reference = 'STORE-SUB>STORE-WIP')
        INSERT INTO Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate)
        VALUES ('2124', 'STOCK_RENAME', N'เปลี่ยนรหัสคลัง STORE-SUB -> STORE-WIP (script 149: คลัง, สิทธิ์, คลังร่วม, Kanban flow)', 'STORE-SUB>STORE-WIP', GETDATE());
    SELECT StockID, StockCode, SharePartsFrom FROM Nexus.Stocks WHERE StockCode = 'STORE-WIP' OR SharePartsFrom LIKE '%STORE-WIP%';
COMMIT;
GO
SET NOEXEC OFF;
GO
