-- ============================================================================
-- 173_Delete_Wrong_Zone.sql : ลบ ZONE ที่เพิ่มผิด พร้อมพื้นที่ที่วาดไว้ (Master Data > Model Line)
--   นนท์ขอ (2026-12-16): ZONE "ZN-OFFIEC / OFFIEC-AP" เขียนผิด ให้ลบพร้อมกรอบที่วาดไว้ 1 กรอบ
--   ทำอะไร: สำรอง ZONE + ZoneModels + ZoneAreas ไว้ที่ Master.Bak_*_20261216 แล้วลบ ZONE ตาม @Code 1 แถว (MODEL ลบตามเอง) + จด Activity Log
--   ไม่ลบ ถ้ามี WORKSTATION, เครื่อง / จุดใช้งาน / FLOW ใน MODEL, BOM, KANBAN, STATION LOGIN, MACHINE, MOLD ใช้อยู่ หรือจำนวนกรอบไม่ตรง @Areas
--   ใช้ซ้ำ: เปลี่ยน @Code + @Areas (และวันที่ของตาราง Bak) แล้วรัน · @Commit = 0 = dry-run, 1 = ลบจริง · ไม่พบรหัส = ไม่ทำอะไร
--   ปกติลบจากหน้าจอได้ (ไอคอนถังขยะใน MODEL / TABLE) · ย้อนกลับ: 173_Delete_Wrong_Zone_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
DECLARE @Commit BIT = 0, @Code NVARCHAR(60) = N'ZN-OFFIEC', @Areas INT = 1;

IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); RETURN; END
BEGIN TRAN;
DECLARE @id INT = (SELECT ZoneID FROM Master.ProductionZones WITH (UPDLOCK, HOLDLOCK) WHERE ZoneCode = @Code);
IF @id IS NULL BEGIN ROLLBACK; SELECT DbServer = @@SERVERNAME, Code = @Code, Deleted = 0, Areas = 0, ZonesLeft = (SELECT COUNT(*) FROM Master.ProductionZones), Committed = 0; RETURN; END
DECLARE @area INT = (SELECT COUNT(*) FROM Master.ZoneAreas WITH (UPDLOCK, HOLDLOCK) WHERE ZoneID = @id);
IF @area <> @Areas
   OR EXISTS (SELECT 1 FROM Master.ZoneMachines WHERE ZoneID = @id) OR EXISTS (SELECT 1 FROM Master.ZonePoints WHERE ZoneID = @id) OR EXISTS (SELECT 1 FROM Master.ZoneFlows WHERE ZoneID = @id)
   OR EXISTS (SELECT 1 FROM Master.Workstations WHERE ZoneID = @id OR NextZoneID = @id) OR EXISTS (SELECT 1 FROM Bom.Steps WHERE ZoneID = @id)
   OR EXISTS (SELECT 1 FROM Kanban.Kanbans WHERE Zone = @Code) OR EXISTS (SELECT 1 FROM Kanban.FlowSteps WHERE Zone = @Code) OR EXISTS (SELECT 1 FROM Kanban.OrderSteps WHERE Zone = @Code)
   OR EXISTS (SELECT 1 FROM Kanban.StationAccounts WHERE Zone = @Code) OR EXISTS (SELECT 1 FROM Master.Machines WHERE MachineZone = @Code) OR EXISTS (SELECT 1 FROM Master.Molds WHERE MoldZone = @Code)
BEGIN ROLLBACK; RAISERROR(N'ZONE is still used or its model changed - nothing was changed', 16, 1); RETURN; END

-- backup (fails when the tables exist: a backup is never overwritten)
SELECT *, BackupDate = GETDATE() INTO Master.Bak_ProductionZones_20261216 FROM Master.ProductionZones WHERE ZoneID = @id;
DECLARE @bak INT = @@ROWCOUNT, @del INT;
SELECT *, BackupDate = GETDATE() INTO Master.Bak_ZoneModels_20261216 FROM Master.ZoneModels WHERE ZoneID = @id;
SELECT *, BackupDate = GETDATE() INTO Master.Bak_ZoneAreas_20261216 FROM Master.ZoneAreas WHERE ZoneID = @id;
DECLARE @bakArea INT = @@ROWCOUNT;

DELETE FROM Master.ProductionZones WHERE ZoneID = @id;
SET @del = @@ROWCOUNT;
IF @del <> 1 OR @bak <> 1 OR @bakArea <> @area OR EXISTS (SELECT 1 FROM Master.ZoneAreas WHERE ZoneID = @id) BEGIN ROLLBACK; RAISERROR(N'count mismatch - nothing was changed', 16, 1); RETURN; END
INSERT INTO Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate) VALUES ('2124', 'MASTER_ZONE_DELETE', CONCAT(N'ZONE: ', @Code, N' | MODEL LINE: AREAS ', @area, N' (script 173)'), @Code, GETDATE());
SELECT DbServer = @@SERVERNAME, Code = @Code, Deleted = @del, Areas = @bakArea, ZonesLeft = (SELECT COUNT(*) FROM Master.ProductionZones), Committed = @Commit;
IF @Commit = 1 COMMIT; ELSE ROLLBACK;
