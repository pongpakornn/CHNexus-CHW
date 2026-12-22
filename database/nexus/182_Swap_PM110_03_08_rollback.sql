-- 182_Swap_PM110_03_08_rollback.sql : สลับชื่อ PM-110-03 / PM-110-08 ใน Layout ที่บันทึกไว้กลับเหมือนก่อนรัน 182 (CHR-Nexus only)
--   ใช้วิธีสลับกลับ ไม่ได้เอาแถวจาก Bak_ ทับ: สิ่งที่แก้ในโซนหลังรัน 182 จึงไม่หาย · Revision + 1 และจด Activity Log เหมือนเดิม
--   หยุดเองถ้ายังไม่ได้สลับ (ไม่มี Bak_ZoneMachines_182 หรือ PM-110-03 ไม่อยู่ใน ZONE PRESS 2) · ตาราง Bak_ ไม่ถูกลบ แค่เปลี่ยนชื่อเป็น Bak_..._182_<วันเวลา>
--   ต้องย้อนโค้ดหน้าเว็บ (catalog.ts) กลับพร้อมกัน · @Commit = 0 = dry-run, 1 = แก้จริง
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
DECLARE @Commit BIT = 0;
DECLARE @A NVARCHAR(80) = N'PM-110-03', @B NVARCHAR(80) = N'PM-110-08', @Zone NVARCHAR(60) = N'PRESS2', @By NVARCHAR(50) = N'script 182';

IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID(N'Master.ZoneMachines', N'U') IS NULL OR COL_LENGTH(N'Master.ModelItems', N'Y') IS NULL
   OR OBJECT_ID(N'Master.Bak_ZoneMachines_182', N'U') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus where script 182 was committed - nothing was changed', 16, 1); RETURN; END

SET @Zone = REPLACE(@Zone, N' ', N'');   -- PRESS 2 and PRESS2 are the same zone

BEGIN TRAN;
-- same lock as a Model Line save, so no screen writes zones in between
DECLARE @lk INT, @nm INT, @nf INT, @ni INT;
EXEC @lk = sp_getapplock @Resource = N'Master.ZoneModels', @LockMode = N'Exclusive', @LockOwner = N'Transaction', @LockTimeout = 5000;
-- and the lock of a LAYOUT save (ModelItemService)
IF @lk >= 0 EXEC @lk = sp_getapplock @Resource = N'Master.ModelItems', @LockMode = N'Exclusive', @LockOwner = N'Transaction', @LockTimeout = 5000;
IF @lk < 0 BEGIN ROLLBACK; RAISERROR(N'Model Line is being saved - try again', 16, 1); RETURN; END
IF NOT EXISTS (SELECT 1 FROM Master.ZoneMachines m JOIN Master.ProductionZones z ON z.ZoneID = m.ZoneID WHERE REPLACE(z.ZoneCode, N' ', N'') = @Zone AND m.ModelID = @A AND m.Source <> N'REMOVE') OR EXISTS (SELECT 1 FROM Master.ZoneMachines m JOIN Master.ProductionZones z ON z.ZoneID = m.ZoneID WHERE REPLACE(z.ZoneCode, N' ', N'') = @Zone AND m.ModelID = @B AND m.Source <> N'REMOVE')
BEGIN ROLLBACK; RAISERROR(N'ZONE %s does not hold %s alone - nothing was changed', 16, 1, @Zone, @A); RETURN; END

CREATE TABLE #n (FromID NVARCHAR(80) NOT NULL, ToID NVARCHAR(80) NOT NULL);
INSERT INTO #n (FromID, ToID) VALUES (@A, @B), (@B, @A);
SELECT ZoneID INTO #z FROM Master.ZoneMachines WHERE ModelID IN (@A, @B)
UNION SELECT f.ZoneID FROM Master.ZoneFlowPoints p JOIN Master.ZoneFlows f ON f.FlowID = p.FlowID WHERE p.ModelID IN (@A, @B);

UPDATE t SET ModelID = n.ToID, MachineCode = (SELECT x.MachineCode FROM Master.Machines x WHERE x.MachineCode = n.ToID COLLATE DATABASE_DEFAULT), UpdatedBy = @By, UpdatedDate = GETDATE()
FROM Master.ZoneMachines t JOIN #n n ON n.FromID = t.ModelID COLLATE DATABASE_DEFAULT;
SET @nm = @@ROWCOUNT;
UPDATE t SET ModelID = n.ToID, UpdatedBy = @By, UpdatedDate = GETDATE() FROM Master.ZoneFlowPoints t JOIN #n n ON n.FromID = t.ModelID COLLATE DATABASE_DEFAULT;
SET @nf = @@ROWCOUNT;
UPDATE t SET ModelID = n.ToID, Revision = (SELECT MAX(Revision) FROM Master.ModelItems WHERE ModelID IN (@A, @B)) + 1, UpdatedBy = @By, UpdatedDate = GETDATE() FROM Master.ModelItems t JOIN #n n ON n.FromID = t.ModelID COLLATE DATABASE_DEFAULT;
SET @ni = @@ROWCOUNT;
-- an open editor with the old names must reload before it can save
UPDATE Master.ZoneModels SET Revision = Revision + 1, UpdatedBy = @By, UpdatedDate = GETDATE() WHERE ZoneID IN (SELECT ZoneID FROM #z);
DECLARE @t NVARCHAR(20) = FORMAT(GETDATE(), N'yyyyMMddHHmmss'), @to NVARCHAR(200);
SET @to = N'Bak_ZoneMachines_182_' + @t; EXEC sp_rename N'Master.Bak_ZoneMachines_182', @to;
IF OBJECT_ID(N'Master.Bak_ZoneFlowPoints_182', N'U') IS NOT NULL BEGIN SET @to = N'Bak_ZoneFlowPoints_182_' + @t; EXEC sp_rename N'Master.Bak_ZoneFlowPoints_182', @to; END
IF OBJECT_ID(N'Master.Bak_ModelItems_182', N'U') IS NOT NULL BEGIN SET @to = N'Bak_ModelItems_182_' + @t; EXEC sp_rename N'Master.Bak_ModelItems_182', @to; END
INSERT INTO Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate)
VALUES ('2124', 'MASTER_ZONE_MODEL', CONCAT(N'SWAP BACK: ', @A, N' <-> ', @B, N' | ZONE MACHINES ', @nm, N' | FLOW POINTS ', @nf, N' | MODEL ITEMS ', @ni, N' (script 182 rollback)'), N'MODEL LINE', GETDATE());
SELECT @@SERVERNAME AS DbServer, z.ZoneCode, m.ModelID, m.MachineCode, m.Source FROM Master.ZoneMachines m JOIN Master.ProductionZones z ON z.ZoneID = m.ZoneID WHERE m.ModelID IN (@A, @B) ORDER BY m.ModelID;
SELECT ModelID, FileName, X, Z, Y, RotY, IsHidden, Revision FROM Master.ModelItems WHERE ModelID IN (@A, @B) ORDER BY ModelID;
-- report only: work stations that name one of the two codes, not changed here
SELECT StationID, StationCode, StationName, ZoneID, MachineCode, Status FROM Master.Workstations WHERE MachineCode IN (@A, @B) ORDER BY StationID;
SELECT @@SERVERNAME AS DbServer, @nm AS ZoneMachines, @nf AS FlowPoints, @ni AS ModelItems, (SELECT COUNT(*) FROM #z) AS ZonesTouched, @Commit AS Committed;
IF @Commit = 1 COMMIT; ELSE ROLLBACK;
