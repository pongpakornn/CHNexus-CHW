-- 183_Copy_Zones_Main_To_Local_rollback.sql : ย้อนสคริปต์ 183 บนฐานเทส (SQLEXPRESS เท่านั้น)
--   ทำอะไร: ลบ ZONE ที่ 183 เพิ่ม (PRESS 1) แล้วคืน PRESS 2 เป็น PRESS2 เดิมทุกค่าจากตาราง Master.Bak_*_20261217 (ZoneID เดิม)
--   หยุดเองโดยไม่เปลี่ยนอะไร: ไม่มีตาราง Bak · มีใครแก้ ZONE หลังคัดลอก (Revision เดินต่อ) · มี WORKSTATION / POINT / FLOW / BOM / KANBAN / MACHINE / MOLD ใช้ ZONE นี้แล้ว
--   ใช้ซ้ำ: เปลี่ยน @Added = รหัส ZONE ที่เพิ่มใหม่ และวันที่ของตาราง Bak ให้ตรงไฟล์หลัก · @Commit = 0 = dry-run, 1 = ทำจริง
--   ตาราง Bak ยังเก็บไว้ (ไม่ลบเอง) จะรัน 183 อีกครั้งต้องเปลี่ยนวันที่ Bak หรือลบตารางเองก่อน
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
DECLARE @Commit BIT = 0, @Added NVARCHAR(50) = N'PRESS 1';
IF @@SERVERNAME NOT LIKE N'%SQLEXPRESS%' OR @@SERVERNAME IS NULL OR DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Test copy (SQLEXPRESS) of CHR-Nexus only - nothing was changed', 16, 1); RETURN; END
IF OBJECT_ID(N'Master.Bak_ProductionZones_20261217') IS NULL OR OBJECT_ID(N'Master.Bak_ZoneModels_20261217') IS NULL OR OBJECT_ID(N'Master.Bak_ZoneAreas_20261217') IS NULL OR OBJECT_ID(N'Master.Bak_ZoneMachines_20261217') IS NULL
BEGIN RAISERROR(N'Backup tables of script 183 not found - nothing was changed', 16, 1); RETURN; END
BEGIN TRAN;
DECLARE @lk INT;
EXEC @lk = sp_getapplock @Resource = N'Master.ZoneModels', @LockMode = N'Exclusive', @LockOwner = N'Transaction', @LockTimeout = 5000;
IF @lk < 0 BEGIN ROLLBACK; RAISERROR(N'Model Line is being saved - try again', 16, 1); RETURN; END
SELECT ZoneID, ZoneCode INTO #k FROM Master.ProductionZones WITH (UPDLOCK, HOLDLOCK) WHERE ZoneCode = @Added OR ZoneID IN (SELECT ZoneID FROM Master.Bak_ProductionZones_20261217);
IF (SELECT COUNT(*) FROM #k) <> 1 + (SELECT COUNT(*) FROM Master.Bak_ProductionZones_20261217)
   OR EXISTS (SELECT 1 FROM #k k JOIN Master.ZoneModels o ON o.ZoneID = k.ZoneID LEFT JOIN Master.Bak_ZoneModels_20261217 b ON b.ZoneID = k.ZoneID WHERE o.Revision <> ISNULL(b.Revision, 0) + 1)
   OR EXISTS (SELECT 1 FROM Master.Workstations w JOIN #k k ON k.ZoneID IN (w.ZoneID, w.NextZoneID)) OR EXISTS (SELECT 1 FROM Bom.Steps s JOIN #k k ON k.ZoneID = s.ZoneID AND k.ZoneCode = @Added)
   OR EXISTS (SELECT 1 FROM Master.ZonePoints x JOIN #k k ON k.ZoneID = x.ZoneID) OR EXISTS (SELECT 1 FROM Master.ZoneFlows x JOIN #k k ON k.ZoneID = x.ZoneID)
   OR EXISTS (SELECT 1 FROM #k k JOIN (SELECT Zone FROM Kanban.Kanbans UNION ALL SELECT Zone FROM Kanban.FlowSteps UNION ALL SELECT Zone FROM Kanban.OrderSteps UNION ALL SELECT Zone FROM Kanban.StationAccounts
                                       UNION ALL SELECT MachineZone FROM Master.Machines UNION ALL SELECT MoldZone FROM Master.Molds) u ON u.Zone = k.ZoneCode)
BEGIN ROLLBACK; RAISERROR(N'These zones are used or were changed after the copy (or not found) - nothing was changed', 16, 1); RETURN; END

DECLARE @del INT, @z INT, @a INT, @m INT;
DELETE FROM Master.ProductionZones WHERE ZoneCode = @Added;   -- model, areas, machines go with it
SET @del = @@ROWCOUNT;
DELETE FROM Master.ZoneModels WHERE ZoneID IN (SELECT ZoneID FROM #k);   -- areas and machines go with it
UPDATE p SET ZoneCode = b.ZoneCode, ZoneName = b.ZoneName, Division = b.Division, Status = b.Status, UpdatedBy = b.UpdatedBy, UpdatedDate = b.UpdatedDate
FROM Master.ProductionZones p JOIN Master.Bak_ProductionZones_20261217 b ON b.ZoneID = p.ZoneID;
SET @z = @@ROWCOUNT;
-- Revision goes on (not back to the old number), so a screen still open on the copied zone cannot save over this
INSERT INTO Master.ZoneModels (ZoneID, Revision, CreatedBy, CreatedDate, UpdatedBy, UpdatedDate) SELECT ZoneID, Revision + 2, CreatedBy, CreatedDate, UpdatedBy, UpdatedDate FROM Master.Bak_ZoneModels_20261217;
SET IDENTITY_INSERT Master.ZoneAreas ON;
INSERT INTO Master.ZoneAreas (AreaID, ZoneID, StationID, X0, X1, Z0, Z1, Name, Shape, SortNo, CreatedBy, CreatedDate, UpdatedBy, UpdatedDate)
SELECT AreaID, ZoneID, StationID, X0, X1, Z0, Z1, Name, Shape, SortNo, CreatedBy, CreatedDate, UpdatedBy, UpdatedDate FROM Master.Bak_ZoneAreas_20261217;
SET @a = @@ROWCOUNT;
SET IDENTITY_INSERT Master.ZoneAreas OFF;
SET IDENTITY_INSERT Master.ZoneMachines ON;
INSERT INTO Master.ZoneMachines (ZoneMachineID, ZoneID, StationID, ModelID, MachineCode, Source, CreatedBy, CreatedDate, UpdatedBy, UpdatedDate)
SELECT ZoneMachineID, ZoneID, StationID, ModelID, MachineCode, Source, CreatedBy, CreatedDate, UpdatedBy, UpdatedDate FROM Master.Bak_ZoneMachines_20261217;
SET @m = @@ROWCOUNT;
SET IDENTITY_INSERT Master.ZoneMachines OFF;
IF @del <> 1 OR @z <> (SELECT COUNT(*) FROM Master.Bak_ProductionZones_20261217) BEGIN ROLLBACK; RAISERROR(N'count mismatch - nothing was changed', 16, 1); RETURN; END
INSERT INTO Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate)
VALUES ('2124', 'MASTER_ZONE_EDIT', CONCAT(N'UNDO COPY FROM MAIN: ZONES REMOVED ', @del, N' RESTORED ', @z, N' | AREAS ', @a, N' | MACHINES ', @m, N' (script 183 rollback)'), N'MODEL LINE', GETDATE());
SELECT @@SERVERNAME AS DbServer, @del AS ZonesDeleted, @z AS ZonesRestored, @a AS AreasRestored, @m AS MachinesRestored, (SELECT COUNT(*) FROM Master.ProductionZones) AS ZonesNow, @Commit AS Committed;
IF @Commit = 1 COMMIT; ELSE ROLLBACK;
