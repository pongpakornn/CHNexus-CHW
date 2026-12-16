-- ============================================================================
-- 176_Clear_Zones_Kanban.sql : ล้างข้อมูล ZONE ทั้งหมด + KANBAN ที่ผูกอยู่ เพื่อตั้งค่าใหม่ตั้งแต่ต้น (CHR-Nexus only)
--   นนท์ ขอ (2026-12-16): ลบข้อมูล ZONE ทั้งหมดแล้วกำหนดใหม่เอง และให้ลบข้อมูล KANBAN ที่เกี่ยวข้องได้
--   ลบเสมอ     : Master.ProductionZones, Workstations, ZoneModels / ZoneAreas / ZoneMachines / ZonePoints / ZoneFlows / ZoneFlowPoints
--               Kanban.FlowSteps, Rules, StationAccounts (ผูก login หน้างาน), PointState (สถานะสดของจุด ระบบสร้างใหม่เอง), Kanban.Kanbans ที่ยังไม่เคยใช้งาน
--   ล้างแค่ลิงก์  : Master.Machines.MachineZone, Master.Molds.MoldZone, Bom.Steps.ZoneID / StationID / KanbanID (เฉพาะ KANBAN ที่ลบ), Kanban.Kanbans.Zone ของใบที่เก็บไว้
--               เครื่อง / แม่พิมพ์ / BOM / สินค้า อยู่ครบทุกแถว
--   สวิตช์ (ค่าเริ่มต้น = ไม่ลบ)
--     @DeleteHistory = 1 : ลบประวัติการผลิตด้วย (Orders, OrderSteps, Cards, CardStepPcs, CardMoves, WorkLogs, StationState, StationSessions, Receipts, Scans, AccClears, ProdOrderKanbans) + KANBAN ทุกใบ
--        ถ้าเก็บไว้ (0)    : KANBAN ที่มี ORDER / SCAN ต้องอยู่ต่อ (FK) แต่ไม่มี FLOW · การ์ดที่ยัง RUNNING ค้างบนบอร์ดและทำต่อไม่ได้ จนกว่าจะสร้างจุด (WORKSTATION) รหัสเดิมกลับมา
--     @DeleteFinal   = 1 : ลบจุด FINAL (Master.LineSideStores) + ล้าง Bom.Products.FinalID
--   ไม่แตะ      : Kanban.KanbanTypes / Formulas / ProblemReasons, Permissions, Users, Stocks, SystemPins, ModelItems, ProductionPlan.* (Dept ชื่อเหมือน ZONE แต่เป็นคนละตัว), เอกสาร, OEE
--   สำรอง      : ทุกแถวของทุกตารางข้างบน -> <Schema>.Bak_<Table>_20261216 (มีตารางสำรองอยู่แล้ว = หยุด ไม่เขียนทับ)
--   ใช้ซ้ำ      : เปลี่ยน @Sfx (และใน rollback) เป็นวันที่รัน · @Commit = 0 = dry-run แสดงจำนวนก่อน / หลัง, 1 = ลบจริง
--   ย้อนกลับ    : 176_Clear_Zones_Kanban_rollback.sql (ก่อนเริ่มสร้าง ZONE ใหม่)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
DECLARE @Commit BIT = 0, @DeleteHistory BIT = 0, @DeleteFinal BIT = 0, @Sfx NVARCHAR(20) = N'20261216';

IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID(N'Master.ZoneFlowPoints', N'U') IS NULL BEGIN RAISERROR(N'Run on CHR-Nexus after script 171 - nothing was changed', 16, 1); RETURN; END

DECLARE @t TABLE (No INT IDENTITY(1, 1) PRIMARY KEY, Sch SYSNAME, Tbl SYSNAME, Kind VARCHAR(10), RowsBefore INT, BackedUp INT, RowsAfter INT, LinksCleared INT NOT NULL DEFAULT (0));
INSERT INTO @t (Sch, Tbl, Kind) VALUES
    (N'Master', N'ProductionZones', 'SETUP'), (N'Master', N'Workstations', 'SETUP'), (N'Master', N'ZoneModels', 'SETUP'), (N'Master', N'ZoneAreas', 'SETUP'), (N'Master', N'ZoneMachines', 'SETUP'),
    (N'Master', N'ZonePoints', 'SETUP'), (N'Master', N'ZoneFlows', 'SETUP'), (N'Master', N'ZoneFlowPoints', 'SETUP'),
    (N'Kanban', N'FlowSteps', 'SETUP'), (N'Kanban', N'Rules', 'SETUP'), (N'Kanban', N'StationAccounts', 'SETUP'), (N'Kanban', N'PointState', 'SETUP'), (N'Kanban', N'Kanbans', 'KANBAN'),
    (N'Master', N'LineSideStores', 'FINAL'),
    (N'Kanban', N'Orders', 'HISTORY'), (N'Kanban', N'OrderSteps', 'HISTORY'), (N'Kanban', N'Cards', 'HISTORY'), (N'Kanban', N'CardStepPcs', 'HISTORY'), (N'Kanban', N'CardMoves', 'HISTORY'), (N'Kanban', N'WorkLogs', 'HISTORY'),
    (N'Kanban', N'StationState', 'HISTORY'), (N'Kanban', N'StationSessions', 'HISTORY'), (N'Kanban', N'Receipts', 'HISTORY'), (N'Kanban', N'Scans', 'HISTORY'), (N'Kanban', N'AccClears', 'HISTORY'), (N'ProductionPlan', N'ProdOrderKanbans', 'HISTORY'),
    (N'Master', N'Machines', 'LINK'), (N'Master', N'Molds', 'LINK'), (N'Bom', N'Steps', 'LINK'), (N'Bom', N'Products', 'LINK');
IF EXISTS (SELECT 1 FROM @t WHERE OBJECT_ID(Sch + N'.' + Tbl, N'U') IS NULL) BEGIN RAISERROR(N'A table is missing - nothing was changed', 16, 1); RETURN; END
IF EXISTS (SELECT 1 FROM @t WHERE OBJECT_ID(Sch + N'.Bak_' + Tbl + N'_' + @Sfx) IS NOT NULL) BEGIN RAISERROR(N'A backup table of this date already exists (a backup is never overwritten) - nothing was changed', 16, 1); RETURN; END

BEGIN TRAN;
-- same lock as a Model Line save, so no screen writes zones in between
DECLARE @lk INT;
EXEC @lk = sp_getapplock @Resource = N'Master.ZoneModels', @LockMode = N'Exclusive', @LockOwner = N'Transaction', @LockTimeout = 5000;
IF @lk < 0 BEGIN ROLLBACK; RAISERROR(N'Model Line is being saved - try again', 16, 1); RETURN; END

-- 1) backup: every row of every table touched · UPDLOCK + HOLDLOCK = nothing can change between the copy and the delete
DECLARE @i INT = 1, @max INT = (SELECT MAX(No) FROM @t), @sql NVARCHAR(MAX), @b INT, @r INT;
WHILE @i <= @max
BEGIN
    SELECT @sql = N'SELECT * INTO ' + QUOTENAME(Sch) + N'.' + QUOTENAME(N'Bak_' + Tbl + N'_' + @Sfx) + N' FROM ' + QUOTENAME(Sch) + N'.' + QUOTENAME(Tbl) + N' WITH (UPDLOCK, HOLDLOCK); SET @b = @@ROWCOUNT; SELECT @r = COUNT(*) FROM ' + QUOTENAME(Sch) + N'.' + QUOTENAME(Tbl) + N';' FROM @t WHERE No = @i;
    EXEC sp_executesql @sql, N'@b INT OUTPUT, @r INT OUTPUT', @b OUTPUT, @r OUTPUT;
    UPDATE @t SET RowsBefore = @r, BackedUp = @b WHERE No = @i;
    SET @i += 1;
END
IF EXISTS (SELECT 1 FROM @t WHERE RowsBefore <> BackedUp) BEGIN ROLLBACK; RAISERROR(N'backup count mismatch - nothing was changed', 16, 1); RETURN; END

-- 2) Kanbans that go: all with @DeleteHistory, else only those never used
DECLARE @gone TABLE (KanbanID INT PRIMARY KEY);
INSERT INTO @gone SELECT KanbanID FROM Kanban.Kanbans k WHERE @DeleteHistory = 1
    OR NOT (EXISTS (SELECT 1 FROM Kanban.Orders x WHERE x.KanbanID = k.KanbanID) OR EXISTS (SELECT 1 FROM Kanban.Receipts x WHERE x.KanbanID = k.KanbanID)
            OR EXISTS (SELECT 1 FROM Kanban.Scans x WHERE x.KanbanID = k.KanbanID) OR EXISTS (SELECT 1 FROM Kanban.AccClears x WHERE x.KanbanID = k.KanbanID));

-- 3) links of rows that stay
UPDATE Master.Machines SET MachineZone = NULL WHERE MachineZone IS NOT NULL;
UPDATE @t SET LinksCleared = @@ROWCOUNT WHERE Tbl = N'Machines';
UPDATE Master.Molds SET MoldZone = NULL WHERE MoldZone IS NOT NULL;
UPDATE @t SET LinksCleared = @@ROWCOUNT WHERE Tbl = N'Molds';
UPDATE Bom.Steps SET ZoneID = NULL, StationID = NULL, KanbanID = CASE WHEN KanbanID IN (SELECT KanbanID FROM @gone) THEN NULL ELSE KanbanID END
WHERE ZoneID IS NOT NULL OR StationID IS NOT NULL OR KanbanID IN (SELECT KanbanID FROM @gone);
UPDATE @t SET LinksCleared = @@ROWCOUNT WHERE Tbl = N'Steps';

-- 4) production history (own switch)
IF @DeleteHistory = 1
BEGIN
    DELETE FROM ProductionPlan.ProdOrderKanbans;
    DELETE FROM Kanban.Receipts;
    DELETE FROM Kanban.Scans;
    DELETE FROM Kanban.AccClears;
    DELETE FROM Kanban.StationSessions;
    DELETE FROM Kanban.Orders;          -- cascade: OrderSteps, Cards, CardStepPcs, CardMoves, WorkLogs, StationState
END

-- 5) Kanban setup
DELETE FROM Kanban.FlowSteps;
DELETE FROM Kanban.Rules;
DELETE FROM Kanban.StationAccounts;
DELETE FROM Kanban.PointState;
DELETE FROM Kanban.Kanbans WHERE KanbanID IN (SELECT KanbanID FROM @gone);
UPDATE Kanban.Kanbans SET Zone = NULL WHERE Zone IS NOT NULL;
UPDATE @t SET LinksCleared = @@ROWCOUNT WHERE Tbl = N'Kanbans';

-- 6) zones
DELETE FROM Master.ZoneModels;          -- cascade: ZoneAreas, ZoneMachines, ZonePoints, ZoneFlows > ZoneFlowPoints
DELETE FROM Master.Workstations;
DELETE FROM Master.ProductionZones;

-- 7) FINAL points (own switch)
IF @DeleteFinal = 1
BEGIN
    UPDATE Bom.Products SET FinalID = NULL WHERE FinalID IS NOT NULL;
    UPDATE @t SET LinksCleared = @@ROWCOUNT WHERE Tbl = N'Products';
    DELETE FROM Master.LineSideStores;
END

-- 8) check + report
SET @i = 1;
WHILE @i <= @max
BEGIN
    SELECT @sql = N'SELECT @r = COUNT(*) FROM ' + QUOTENAME(Sch) + N'.' + QUOTENAME(Tbl) + N';' FROM @t WHERE No = @i;
    EXEC sp_executesql @sql, N'@r INT OUTPUT', @r OUTPUT;
    UPDATE @t SET RowsAfter = @r WHERE No = @i;
    SET @i += 1;
END
IF EXISTS (SELECT 1 FROM @t WHERE (Kind = 'SETUP' OR (Kind = 'HISTORY' AND @DeleteHistory = 1) OR (Kind = 'FINAL' AND @DeleteFinal = 1)) AND RowsAfter <> 0)
   OR EXISTS (SELECT 1 FROM @t WHERE (Kind = 'LINK' OR (Kind = 'HISTORY' AND @DeleteHistory = 0) OR (Kind = 'FINAL' AND @DeleteFinal = 0)) AND RowsAfter <> RowsBefore)
BEGIN ROLLBACK; RAISERROR(N'count mismatch - nothing was changed', 16, 1); RETURN; END

DECLARE @zones INT = (SELECT RowsBefore FROM @t WHERE Tbl = N'ProductionZones'), @kb INT = (SELECT COUNT(*) FROM @gone);
INSERT INTO Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate)
VALUES ('2124', 'MASTER_ZONE_CLEAR', CONCAT(N'CLEAR ALL ZONES: ', @zones, N' | KANBAN ', @kb, N' | HISTORY ', IIF(@DeleteHistory = 1, N'DELETED', N'KEPT'), N' | FINAL ', IIF(@DeleteFinal = 1, N'DELETED', N'KEPT'), N' (script 176)'), N'ALL', GETDATE());

SELECT Sch + N'.' + Tbl AS TableName, Kind, RowsBefore, BackedUp, RowsAfter, RowsBefore - RowsAfter AS Deleted, LinksCleared FROM @t ORDER BY No;
SELECT @@SERVERNAME AS DbServer, @DeleteHistory AS DeleteHistory, @DeleteFinal AS DeleteFinal, (SELECT COUNT(*) FROM Kanban.Kanbans) AS KanbansKept, (SELECT COUNT(*) FROM Kanban.Cards WHERE Status <> N'DONE') AS OpenCardsLeftWithoutPoint, @Commit AS Committed;
IF @Commit = 1 COMMIT; ELSE ROLLBACK;
