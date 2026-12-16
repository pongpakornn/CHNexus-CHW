-- ============================================================================
-- 177_Delete_Zone_Store.sql : ลบเฉพาะ ZONE "STORE" (Store Out Source, INACTIVE) - ทางเลือกแบบแคบแทน script 176 (CHR-Nexus only)
--   ทำไมต้องใช้ script: หน้าจอไม่ให้ลบ เพราะนับคำว่า STORE ใน KANBAN FLOW / ORDER ว่าเป็น ZONE นี้ ทั้งที่เป็น "ประเภทขั้น STORE" (STORE-WIP / STORE-FG)
--   ทำอะไร: สำรอง ZONE + ZoneModels ไว้ที่ Master.Bak_*_177_20261216 แล้วลบ ZONE 1 แถว (MODEL ลบตาม) + จด Activity Log · KANBAN ไม่ถูกแตะ
--   ไม่ลบ ถ้ามี WORKSTATION, พื้นที่ / เครื่อง / จุด / FLOW ใน MODEL, BOM, KANBAN master, STATION LOGIN, MACHINE, MOLD ใช้อยู่ หรือ ZONE ไม่ใช่ INACTIVE
--   ใช้ซ้ำ: @Commit = 0 = dry-run, 1 = ลบจริง · ไม่พบรหัส = ไม่ทำอะไร · ย้อนกลับ: 177_Delete_Zone_Store_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
DECLARE @Commit BIT = 0, @Code NVARCHAR(60) = N'STORE';

IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); RETURN; END
BEGIN TRAN;
DECLARE @id INT = (SELECT ZoneID FROM Master.ProductionZones WITH (UPDLOCK, HOLDLOCK) WHERE ZoneCode = @Code);
IF @id IS NULL BEGIN ROLLBACK; SELECT @@SERVERNAME AS DbServer, @Code AS Code, 0 AS Deleted, (SELECT COUNT(*) FROM Master.ProductionZones) AS ZonesLeft, 0 AS Committed; RETURN; END
IF EXISTS (SELECT 1 FROM Master.ProductionZones WHERE ZoneID = @id AND Status <> N'INACTIVE')
   OR EXISTS (SELECT 1 FROM Master.ZoneAreas WITH (UPDLOCK, HOLDLOCK) WHERE ZoneID = @id) OR EXISTS (SELECT 1 FROM Master.ZoneMachines WHERE ZoneID = @id)
   OR EXISTS (SELECT 1 FROM Master.ZonePoints WHERE ZoneID = @id) OR EXISTS (SELECT 1 FROM Master.ZoneFlows WHERE ZoneID = @id)
   OR EXISTS (SELECT 1 FROM Master.Workstations WHERE ZoneID = @id OR NextZoneID = @id) OR EXISTS (SELECT 1 FROM Bom.Steps WHERE ZoneID = @id)
   OR EXISTS (SELECT 1 FROM Kanban.Kanbans WHERE Zone = @Code) OR EXISTS (SELECT 1 FROM Kanban.StationAccounts WHERE Zone = @Code)
   OR EXISTS (SELECT 1 FROM Master.Machines WHERE MachineZone = @Code) OR EXISTS (SELECT 1 FROM Master.Molds WHERE MoldZone = @Code)
   OR EXISTS (SELECT 1 FROM Kanban.FlowSteps WHERE Zone = @Code AND Point NOT IN (N'STORE-WIP', N'STORE-FG')) OR EXISTS (SELECT 1 FROM Kanban.OrderSteps WHERE Zone = @Code AND Point NOT IN (N'STORE-WIP', N'STORE-FG'))
BEGIN ROLLBACK; RAISERROR(N'ZONE is still used or active - nothing was changed', 16, 1); RETURN; END

SELECT * INTO Master.Bak_ProductionZones_177_20261216 FROM Master.ProductionZones WHERE ZoneID = @id;
DECLARE @bak INT = @@ROWCOUNT, @del INT;
SELECT * INTO Master.Bak_ZoneModels_177_20261216 FROM Master.ZoneModels WHERE ZoneID = @id;
DELETE FROM Master.ProductionZones WHERE ZoneID = @id;
SET @del = @@ROWCOUNT;
IF @del <> 1 OR @bak <> 1 BEGIN ROLLBACK; RAISERROR(N'count mismatch - nothing was changed', 16, 1); RETURN; END
INSERT INTO Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate) VALUES ('2124', 'MASTER_ZONE_DELETE', CONCAT(N'ZONE: ', @Code, N' (script 177)'), @Code, GETDATE());
SELECT @@SERVERNAME AS DbServer, @Code AS Code, @del AS Deleted, (SELECT COUNT(*) FROM Master.ProductionZones) AS ZonesLeft, @Commit AS Committed;
IF @Commit = 1 COMMIT; ELSE ROLLBACK;
