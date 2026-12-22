-- ============================================================================
-- 182_Swap_PM110_03_08.sql : สลับชื่อเครื่อง PM-110-03 กับ PM-110-08 ใน Layout ที่บันทึกไว้ของ MODEL LINE (CHR-Nexus only)
--   นนท์ ขอ (2026-12-17): ป้ายจริงบนเครื่องไม่ตรงกับโมเดล 3 มิติ · เครื่องที่ FACTORY 6 (140.926, -17.8) คือ PM-110-03, เครื่องที่ FACTORY 4 (74.073, -3.971) เป็น PM-110-08
--   ทำอะไร: สลับเฉพาะ "ชื่อ" ตัวเครื่องและตำแหน่งอยู่ที่เดิม
--     Master.ZoneMachines   ModelID + MachineCode (MachineCode ใส่เฉพาะรหัสที่มีใน Master.Machines) -> เครื่องใน ZONE PRESS 2 กลายเป็น PM-110-03
--     Master.ZoneFlowPoints ModelID ของจุด Flow ที่เกาะเครื่องสองตัวนี้ (ถ้ามี) · Master.ModelItems ModelID ของการย้าย / ซ่อน (ถ้ามี)
--     Master.ZoneModels     Revision + 1 เฉพาะโซนที่โดน (หน้าที่เปิดค้างไว้ต้องโหลดใหม่ก่อนบันทึก) · จด Activity Log 1 แถว
--     ไม่แตะ: Master.Machines, Master.Workstations, OEE, EDP, Kanban (ที่นั่นใช้รหัสเครื่องจริงอยู่แล้ว)
--   สำรองแถวก่อนแก้ไว้ที่ Master.Bak_ZoneMachines_182 / Bak_ZoneFlowPoints_182 / Bak_ModelItems_182 (ลบทิ้งได้เมื่อยืนยันผลแล้ว)
--   รันซ้ำปลอดภัย: สลับเฉพาะเมื่อ @B ยังอยู่ใน ZONE @Zone และ @A ยังไม่อยู่ · สลับแล้วรันอีก = หยุดเอง ไม่สลับกลับ
--   รันคู่กับโค้ดหน้าเว็บที่สลับ catalog.ts แล้วเท่านั้น (ลงโค้ดแล้วรันทันที) · ฐานทดสอบ (Local) ให้รัน 183 ก่อน แล้วค่อยรัน 182 · ไม่ต้องรัน 180 ถ้ามีโซน PRESS 2 อยู่แล้ว
--   รหัสโซน PRESS 2 / PRESS2 ถือเป็นโซนเดียวกัน (ไม่สนช่องว่าง) · แสดงแถว Master.Workstations ที่ใช้รหัสสองเครื่องนี้ให้ดูอย่างเดียว ไม่แก้
--   ใช้ซ้ำ: เปลี่ยน @A, @B (สองเครื่องที่สลับ) และ @Zone (โซนที่ตอนนี้มีชื่อ @B แต่ต้องเป็น @A) + ชื่อตาราง Bak_ · @Commit = 0 = dry-run, 1 = แก้จริง
--   ย้อนกลับ: 182_Swap_PM110_03_08_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
DECLARE @Commit BIT = 0;
DECLARE @A NVARCHAR(80) = N'PM-110-03', @B NVARCHAR(80) = N'PM-110-08', @Zone NVARCHAR(60) = N'PRESS2', @By NVARCHAR(50) = N'script 182';

IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID(N'Master.ZoneMachines', N'U') IS NULL OR COL_LENGTH(N'Master.ModelItems', N'Y') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus after scripts 171-179 - nothing was changed', 16, 1); RETURN; END

SET @Zone = REPLACE(@Zone, N' ', N'');   -- PRESS 2 and PRESS2 are the same zone

BEGIN TRAN;
-- same lock as a Model Line save, so no screen writes zones in between
DECLARE @lk INT, @nm INT, @nf INT, @ni INT;
EXEC @lk = sp_getapplock @Resource = N'Master.ZoneModels', @LockMode = N'Exclusive', @LockOwner = N'Transaction', @LockTimeout = 5000;
-- and the lock of a LAYOUT save (ModelItemService)
IF @lk >= 0 EXEC @lk = sp_getapplock @Resource = N'Master.ModelItems', @LockMode = N'Exclusive', @LockOwner = N'Transaction', @LockTimeout = 5000;
IF @lk < 0 BEGIN ROLLBACK; RAISERROR(N'Model Line is being saved - try again', 16, 1); RETURN; END
IF EXISTS (SELECT 1 FROM Master.ZoneMachines m JOIN Master.ProductionZones z ON z.ZoneID = m.ZoneID WHERE REPLACE(z.ZoneCode, N' ', N'') = @Zone AND m.ModelID = @A AND m.Source <> N'REMOVE')
BEGIN ROLLBACK; RAISERROR(N'Already swapped: %s is in ZONE %s - nothing was changed', 16, 1, @A, @Zone); RETURN; END
IF NOT EXISTS (SELECT 1 FROM Master.ZoneMachines m JOIN Master.ProductionZones z ON z.ZoneID = m.ZoneID WHERE REPLACE(z.ZoneCode, N' ', N'') = @Zone AND m.ModelID = @B AND m.Source <> N'REMOVE')
BEGIN ROLLBACK; RAISERROR(N'%s is not in ZONE %s - nothing was changed', 16, 1, @B, @Zone); RETURN; END
IF OBJECT_ID(N'Master.Bak_ZoneMachines_182', N'U') IS NOT NULL OR OBJECT_ID(N'Master.Bak_ZoneFlowPoints_182', N'U') IS NOT NULL OR OBJECT_ID(N'Master.Bak_ModelItems_182', N'U') IS NOT NULL
BEGIN ROLLBACK; RAISERROR(N'Backup tables Bak_*_182 are still here - check them first, nothing was changed', 16, 1); RETURN; END

CREATE TABLE #n (FromID NVARCHAR(80) NOT NULL, ToID NVARCHAR(80) NOT NULL);
INSERT INTO #n (FromID, ToID) VALUES (@A, @B), (@B, @A);
SELECT ZoneID INTO #z FROM Master.ZoneMachines WHERE ModelID IN (@A, @B)
UNION SELECT f.ZoneID FROM Master.ZoneFlowPoints p JOIN Master.ZoneFlows f ON f.FlowID = p.FlowID WHERE p.ModelID IN (@A, @B);
SELECT * INTO Master.Bak_ZoneMachines_182 FROM Master.ZoneMachines WHERE ModelID IN (@A, @B);
SELECT * INTO Master.Bak_ZoneFlowPoints_182 FROM Master.ZoneFlowPoints WHERE ModelID IN (@A, @B);
SELECT * INTO Master.Bak_ModelItems_182 FROM Master.ModelItems WHERE ModelID IN (@A, @B);

UPDATE t SET ModelID = n.ToID, MachineCode = (SELECT x.MachineCode FROM Master.Machines x WHERE x.MachineCode = n.ToID COLLATE DATABASE_DEFAULT), UpdatedBy = @By, UpdatedDate = GETDATE()
FROM Master.ZoneMachines t JOIN #n n ON n.FromID = t.ModelID COLLATE DATABASE_DEFAULT;
SET @nm = @@ROWCOUNT;
UPDATE t SET ModelID = n.ToID, UpdatedBy = @By, UpdatedDate = GETDATE() FROM Master.ZoneFlowPoints t JOIN #n n ON n.FromID = t.ModelID COLLATE DATABASE_DEFAULT;
SET @nf = @@ROWCOUNT;
UPDATE t SET ModelID = n.ToID, Revision = (SELECT MAX(Revision) FROM Master.ModelItems WHERE ModelID IN (@A, @B)) + 1, UpdatedBy = @By, UpdatedDate = GETDATE() FROM Master.ModelItems t JOIN #n n ON n.FromID = t.ModelID COLLATE DATABASE_DEFAULT;
SET @ni = @@ROWCOUNT;
-- an open editor with the old names must reload before it can save
UPDATE Master.ZoneModels SET Revision = Revision + 1, UpdatedBy = @By, UpdatedDate = GETDATE() WHERE ZoneID IN (SELECT ZoneID FROM #z);
IF @nm <> (SELECT COUNT(*) FROM Master.Bak_ZoneMachines_182) OR @nf <> (SELECT COUNT(*) FROM Master.Bak_ZoneFlowPoints_182) OR @ni <> (SELECT COUNT(*) FROM Master.Bak_ModelItems_182)
BEGIN ROLLBACK; RAISERROR(N'count mismatch - nothing was changed', 16, 1); RETURN; END
INSERT INTO Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate)
VALUES ('2124', 'MASTER_ZONE_MODEL', CONCAT(N'SWAP NAMES: ', @A, N' <-> ', @B, N' | ZONE MACHINES ', @nm, N' | FLOW POINTS ', @nf, N' | MODEL ITEMS ', @ni, N' (script 182)'), N'MODEL LINE', GETDATE());
SELECT @@SERVERNAME AS DbServer, z.ZoneCode, m.ModelID, m.MachineCode, m.Source FROM Master.ZoneMachines m JOIN Master.ProductionZones z ON z.ZoneID = m.ZoneID WHERE m.ModelID IN (@A, @B) ORDER BY m.ModelID;
SELECT ModelID, FileName, X, Z, Y, RotY, IsHidden, Revision FROM Master.ModelItems WHERE ModelID IN (@A, @B) ORDER BY ModelID;
-- report only: work stations that name one of the two codes, not changed here
SELECT StationID, StationCode, StationName, ZoneID, MachineCode, Status FROM Master.Workstations WHERE MachineCode IN (@A, @B) ORDER BY StationID;
SELECT @@SERVERNAME AS DbServer, @nm AS ZoneMachines, @nf AS FlowPoints, @ni AS ModelItems, (SELECT COUNT(*) FROM #z) AS ZonesTouched, @Commit AS Committed;
IF @Commit = 1 COMMIT; ELSE ROLLBACK;
