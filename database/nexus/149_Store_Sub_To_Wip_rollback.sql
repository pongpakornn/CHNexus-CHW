-- 149_Store_Sub_To_Wip_rollback.sql : STORE-WIP -> STORE-SUB from the 149 backup tables (CHR-Nexus only)
--   note: also renames STORE-WIP permissions / flow steps added after 149, and restores SharePartsFrom as it was before 149
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID('Nexus.Bak_Wip_Stocks_20261208') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus after 149 - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
BEGIN TRAN;
    UPDATE s SET StockCode = b.StockCode, SharePartsFrom = b.SharePartsFrom FROM Nexus.Stocks s JOIN Nexus.Bak_Wip_Stocks_20261208 b ON b.StockID = s.StockID;
    PRINT CONCAT('Stocks      ', @@ROWCOUNT);
    UPDATE Nexus.Permissions SET SystemID = 'STORE-SUB' WHERE SystemID = 'STORE-WIP';   PRINT CONCAT('Permissions ', @@ROWCOUNT);
    IF OBJECT_ID(N'Kanban.CK_FlowSteps_Point', N'C') IS NOT NULL ALTER TABLE Kanban.FlowSteps DROP CONSTRAINT CK_FlowSteps_Point;
    UPDATE Kanban.FlowSteps  SET Point = 'STORE-SUB' WHERE Point = 'STORE-WIP';         PRINT CONCAT('FlowSteps   ', @@ROWCOUNT);
    UPDATE Kanban.OrderSteps SET Point = 'STORE-SUB' WHERE Point = 'STORE-WIP';         PRINT CONCAT('OrderSteps  ', @@ROWCOUNT);
    ALTER TABLE Kanban.FlowSteps WITH CHECK ADD CONSTRAINT CK_FlowSteps_Point
        CHECK (Zone <> N'LINE-SIDE STORE' AND (Zone <> N'STORE' OR Point IN (N'STORE-FG', N'STORE-SUB')));
    DELETE FROM Nexus.SystemLogs WHERE ActionType = 'STOCK_RENAME' AND Reference = 'STORE-SUB>STORE-WIP';
COMMIT;
GO
SET NOEXEC OFF;
GO
