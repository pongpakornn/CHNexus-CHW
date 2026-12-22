-- ============================================================================
-- 176_Clear_Zones_Kanban_rollback.sql : คืน ZONE / KANBAN / ประวัติ ที่ script 176 ลบ จาก <Schema>.Bak_<Table>_20261216 (CHR-Nexus only)
--   ใส่คืนเฉพาะแถวที่หายไป (เทียบ PRIMARY KEY, ID เดิม) และลิงก์ที่ว่างอยู่ · แถวที่แก้หลังล้างไม่ถูกทับ · ตารางสำรองยังเก็บไว้ · รันซ้ำได้
--   สร้าง ZONE / WORKSTATION / KANBAN รหัสเดิมใหม่ไปแล้ว = หยุด ไม่ทำอะไร (ลบหรือเปลี่ยนรหัสตัวใหม่ก่อน) · @Commit = 0 = dry-run, 1 = คืนจริง
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
DECLARE @Commit BIT = 0, @Sfx NVARCHAR(20) = N'20261216';

-- parents first
DECLARE @t TABLE (No INT IDENTITY(1, 1) PRIMARY KEY, Sch SYSNAME, Tbl SYSNAME, InBackup INT, Restored INT, RowsNow INT);
INSERT INTO @t (Sch, Tbl) VALUES
    (N'Master', N'LineSideStores'), (N'Master', N'ProductionZones'), (N'Master', N'Workstations'), (N'Master', N'ZoneModels'), (N'Master', N'ZoneAreas'), (N'Master', N'ZoneMachines'), (N'Master', N'ZonePoints'), (N'Master', N'ZoneFlows'), (N'Master', N'ZoneFlowPoints'),
    (N'Kanban', N'Kanbans'), (N'Kanban', N'FlowSteps'), (N'Kanban', N'Rules'), (N'Kanban', N'StationAccounts'), (N'Kanban', N'PointState'),
    (N'Kanban', N'Orders'), (N'Kanban', N'OrderSteps'), (N'Kanban', N'Cards'), (N'Kanban', N'CardStepPcs'), (N'Kanban', N'CardMoves'), (N'Kanban', N'WorkLogs'), (N'Kanban', N'StationState'),
    (N'Kanban', N'StationSessions'), (N'Kanban', N'Receipts'), (N'Kanban', N'Scans'), (N'Kanban', N'AccClears'), (N'ProductionPlan', N'ProdOrderKanbans');
IF DB_NAME() <> N'CHR-Nexus' OR EXISTS (SELECT 1 FROM @t WHERE OBJECT_ID(Sch + N'.Bak_' + Tbl + N'_' + @Sfx, N'U') IS NULL)
BEGIN RAISERROR(N'Run on CHR-Nexus after 176 (backup tables not found) - nothing was changed', 16, 1); RETURN; END

BEGIN TRAN;
DECLARE @lk INT;
EXEC @lk = sp_getapplock @Resource = N'Master.ZoneModels', @LockMode = N'Exclusive', @LockOwner = N'Transaction', @LockTimeout = 5000;
IF @lk < 0 BEGIN ROLLBACK; RAISERROR(N'Model Line is being saved - try again', 16, 1); RETURN; END

DECLARE @sql NVARCHAR(MAX), @hit INT;
SET @sql = REPLACE(N'SELECT @hit = (SELECT COUNT(*) FROM Master.ProductionZones z JOIN Master.Bak_ProductionZones_~ b ON b.ZoneCode = z.ZoneCode AND b.ZoneID <> z.ZoneID)
    + (SELECT COUNT(*) FROM Master.Workstations z JOIN Master.Bak_Workstations_~ b ON b.StationCode = z.StationCode AND b.StationID <> z.StationID)
    + (SELECT COUNT(*) FROM Master.LineSideStores z JOIN Master.Bak_LineSideStores_~ b ON b.StoreCode = z.StoreCode AND b.StoreID <> z.StoreID)
    + (SELECT COUNT(*) FROM Kanban.Kanbans z JOIN Kanban.Bak_Kanbans_~ b ON b.KanbanCode = z.KanbanCode AND b.KanbanID <> z.KanbanID);', N'~', @Sfx);
EXEC sp_executesql @sql, N'@hit INT OUTPUT', @hit OUTPUT;
IF @hit > 0 BEGIN ROLLBACK; RAISERROR(N'%d code(s) were created again after 176 - remove or rename them first, nothing was changed', 16, 1, @hit); RETURN; END

DECLARE @i INT = 1, @max INT = (SELECT MAX(No) FROM @t), @live NVARCHAR(300), @bak NVARCHAR(300), @id INT, @cols NVARCHAR(MAX), @pk NVARCHAR(MAX), @b INT, @n INT, @r INT;
WHILE @i <= @max
BEGIN
    SELECT @live = QUOTENAME(Sch) + N'.' + QUOTENAME(Tbl), @bak = QUOTENAME(Sch) + N'.' + QUOTENAME(N'Bak_' + Tbl + N'_' + @Sfx) FROM @t WHERE No = @i;
    SET @id = OBJECT_ID(@live);
    -- columns both sides have (a column added after the backup keeps its default)
    SELECT @cols = STRING_AGG(CAST(QUOTENAME(c.name) AS NVARCHAR(MAX)), N', ') FROM sys.columns c WHERE c.object_id = @id AND c.is_computed = 0 AND EXISTS (SELECT 1 FROM sys.columns x WHERE x.object_id = OBJECT_ID(@bak) AND x.name = c.name);
    SELECT @pk = STRING_AGG(CAST(N'l.' + QUOTENAME(COL_NAME(@id, ic.column_id)) + N' = b.' + QUOTENAME(COL_NAME(@id, ic.column_id)) AS NVARCHAR(MAX)), N' AND ')
    FROM sys.indexes x JOIN sys.index_columns ic ON ic.object_id = x.object_id AND ic.index_id = x.index_id WHERE x.object_id = @id AND x.is_primary_key = 1;
    SET @sql = IIF(OBJECTPROPERTY(@id, 'TableHasIdentity') = 1, N'SET IDENTITY_INSERT ' + @live + N' ON; ', N'')
        + N'INSERT INTO ' + @live + N' (' + @cols + N') SELECT ' + @cols + N' FROM ' + @bak + N' b WHERE NOT EXISTS (SELECT 1 FROM ' + @live + N' l WHERE ' + @pk + N'); SET @n = @@ROWCOUNT; '
        + IIF(OBJECTPROPERTY(@id, 'TableHasIdentity') = 1, N'SET IDENTITY_INSERT ' + @live + N' OFF; ', N'')
        + N'SELECT @b = COUNT(*) FROM ' + @bak + N'; SELECT @r = COUNT(*) FROM ' + @live + N';';
    EXEC sp_executesql @sql, N'@n INT OUTPUT, @b INT OUTPUT, @r INT OUTPUT', @n OUTPUT, @b OUTPUT, @r OUTPUT;
    UPDATE @t SET InBackup = @b, Restored = @n, RowsNow = @r WHERE No = @i;
    SET @i += 1;
END

-- links that are still empty
DECLARE @mc INT, @md INT, @st INT, @pr INT, @kb INT;
SET @sql = REPLACE(N'UPDATE m SET MachineZone = b.MachineZone FROM Master.Machines m JOIN Master.Bak_Machines_~ b ON b.MachineID = m.MachineID WHERE m.MachineZone IS NULL AND b.MachineZone IS NOT NULL; SET @mc = @@ROWCOUNT;
    UPDATE m SET MoldZone = b.MoldZone FROM Master.Molds m JOIN Master.Bak_Molds_~ b ON b.MoldID = m.MoldID WHERE m.MoldZone IS NULL AND b.MoldZone IS NOT NULL; SET @md = @@ROWCOUNT;
    UPDATE s SET ZoneID = ISNULL(s.ZoneID, b.ZoneID), StationID = ISNULL(s.StationID, b.StationID), KanbanID = ISNULL(s.KanbanID, b.KanbanID) FROM Bom.Steps s JOIN Bom.Bak_Steps_~ b ON b.StepID = s.StepID
    WHERE (s.ZoneID IS NULL AND b.ZoneID IS NOT NULL) OR (s.StationID IS NULL AND b.StationID IS NOT NULL) OR (s.KanbanID IS NULL AND b.KanbanID IS NOT NULL); SET @st = @@ROWCOUNT;
    UPDATE p SET FinalID = b.FinalID FROM Bom.Products p JOIN Bom.Bak_Products_~ b ON b.BomID = p.BomID WHERE p.FinalID IS NULL AND b.FinalID IS NOT NULL; SET @pr = @@ROWCOUNT;
    UPDATE k SET Zone = b.Zone FROM Kanban.Kanbans k JOIN Kanban.Bak_Kanbans_~ b ON b.KanbanID = k.KanbanID WHERE k.Zone IS NULL AND b.Zone IS NOT NULL; SET @kb = @@ROWCOUNT;', N'~', @Sfx);
EXEC sp_executesql @sql, N'@mc INT OUTPUT, @md INT OUTPUT, @st INT OUTPUT, @pr INT OUTPUT, @kb INT OUTPUT', @mc OUTPUT, @md OUTPUT, @st OUTPUT, @pr OUTPUT, @kb OUTPUT;

SELECT Sch + N'.' + Tbl AS TableName, InBackup, Restored, RowsNow FROM @t ORDER BY No;
SELECT @@SERVERNAME AS DbServer, @mc AS MachineLinks, @md AS MoldLinks, @st AS BomStepLinks, @pr AS BomFinalLinks, @kb AS KanbanZones, @Commit AS Committed;
IF @Commit = 1 COMMIT; ELSE ROLLBACK;
