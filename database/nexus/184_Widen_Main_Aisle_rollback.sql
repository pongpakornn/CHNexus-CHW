-- 184_Widen_Main_Aisle_rollback.sql : คืนพิกัดก่อนขยายถนนกลาง (ย้อนสคริปต์ 184, CHR-Nexus only) · รันพร้อมถอยโค้ดหน้าเว็บกลับเป็นโมเดลเดิม
--   ทำอะไร: คืนค่าทุกแถวจาก Master.Bak_*_184 แล้วเอาเครื่องหมาย Script184 ออก · Revision เดินต่อ (หน้าที่เปิดค้างไว้ต้องโหลดใหม่) · จด Activity Log
--   หยุดเองโดยไม่เปลี่ยนอะไร: 184 ยังไม่ได้รัน / ไม่มีตาราง Bak · มีใครแก้หรือเพิ่ม ZONE / ของ / หมุด ฝั่งเหนือของเส้นหลังรัน 184 (พิกัดใหม่จะคืนไม่ได้) จะแสดงรายการให้ดู
--   ตาราง Bak ยังเก็บไว้ (ไม่ลบเอง) จะรัน 184 อีกครั้งต้องลบตาราง Bak_*_184 เองก่อน · @Cut / @By / @Snap ต้องตรงกับตอนรัน 184 · @Commit = 0 = dry-run, 1 = ทำจริง
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
DECLARE @Commit BIT = 0;
DECLARE @Cut FLOAT = -13.35, @By FLOAT = 4.5, @Snap FLOAT = 0.3;
IF DB_NAME() <> N'CHR-Nexus' OR NOT EXISTS (SELECT 1 FROM sys.extended_properties WHERE class = 1 AND major_id = OBJECT_ID(N'Master.ZoneModels') AND minor_id = 0 AND name = N'Script184')
   OR (SELECT COUNT(*) FROM sys.tables WHERE schema_id = SCHEMA_ID(N'Master') AND name IN (N'Bak_ZoneAreas_184', N'Bak_ZonePoints_184', N'Bak_ZoneFlowPoints_184', N'Bak_ZoneModels_184', N'Bak_ModelItems_184', N'Bak_SystemPins_184')) <> 6
BEGIN RAISERROR(N'Script 184 was not run here, or its backup tables are gone - nothing was changed', 16, 1); RETURN; END
BEGIN TRAN;
DECLARE @lk INT, @lk2 INT;
EXEC @lk = sp_getapplock @Resource = N'Master.ZoneModels', @LockMode = N'Exclusive', @LockOwner = N'Transaction', @LockTimeout = 5000;
EXEC @lk2 = sp_getapplock @Resource = N'Master.ModelItems', @LockMode = N'Exclusive', @LockOwner = N'Transaction', @LockTimeout = 5000;
IF @lk < 0 OR @lk2 < 0 BEGIN ROLLBACK; RAISERROR(N'The model is being saved - try again', 16, 1); RETURN; END

-- rows saved again, deleted or added north of the cut since 184: their coordinates belong to the wider plant
DECLARE @bad TABLE (T NVARCHAR(20), What NVARCHAR(200));   -- a table variable survives the ROLLBACK below
INSERT INTO @bad SELECT x.T, x.What FROM (
    SELECT N'ZONE' AS T, CONCAT(b.ZoneID, N' ', z.ZoneCode) AS What FROM Master.Bak_ZoneModels_184 b LEFT JOIN Master.ZoneModels m WITH (UPDLOCK, HOLDLOCK) ON m.ZoneID = b.ZoneID LEFT JOIN Master.ProductionZones z ON z.ZoneID = b.ZoneID WHERE m.ZoneID IS NULL OR m.Revision <> b.Revision + 1
    UNION ALL SELECT N'AREA', CONCAT(a.AreaID, N' ', a.Name) FROM Master.ZoneAreas a WHERE a.Z1 > @Cut + @Snap AND a.AreaID NOT IN (SELECT AreaID FROM Master.Bak_ZoneAreas_184)
    UNION ALL SELECT N'POINT', p.PointName FROM Master.ZonePoints p WHERE p.Z > @Cut AND p.PointID NOT IN (SELECT PointID FROM Master.Bak_ZonePoints_184)
    UNION ALL SELECT N'FLOW POINT', CAST(p.FlowPointID AS NVARCHAR(20)) FROM Master.ZoneFlowPoints p WHERE p.Z > @Cut AND p.FlowPointID NOT IN (SELECT FlowPointID FROM Master.Bak_ZoneFlowPoints_184)
    UNION ALL SELECT N'ITEM', COALESCE(i.ModelID, b.ModelID) FROM (SELECT * FROM Master.ModelItems WITH (UPDLOCK, HOLDLOCK)) i FULL JOIN Master.Bak_ModelItems_184 b ON b.ItemID = i.ItemID WHERE (b.ItemID IS NULL AND i.Z > @Cut) OR (b.ItemID IS NOT NULL AND (i.ItemID IS NULL OR i.Revision <> b.Revision + 1))
    UNION ALL SELECT N'PIN', COALESCE(i.SystemKey, b.SystemKey) FROM (SELECT * FROM Master.SystemPins WITH (UPDLOCK, HOLDLOCK)) i FULL JOIN Master.Bak_SystemPins_184 b ON b.PinID = i.PinID
              WHERE (b.PinID IS NULL AND i.Z > @Cut) OR (b.PinID IS NOT NULL AND (i.PinID IS NULL OR i.X <> b.X OR i.Y <> b.Y OR ABS(i.Z - b.Z - @By) > 0.001 OR i.SystemKey <> b.SystemKey))) x;
IF EXISTS (SELECT 1 FROM @bad)
BEGIN ROLLBACK; SELECT * FROM @bad ORDER BY T, What; RAISERROR(N'These rows were changed or added after script 184 - nothing was changed', 16, 1); RETURN; END

DECLARE @na INT, @np INT, @nf INT, @ni INT, @ns INT;
UPDATE t SET X0 = b.X0, X1 = b.X1, Z0 = b.Z0, Z1 = b.Z1, Shape = b.Shape, UpdatedBy = b.UpdatedBy, UpdatedDate = b.UpdatedDate FROM Master.ZoneAreas t JOIN Master.Bak_ZoneAreas_184 b ON b.AreaID = t.AreaID; SET @na = @@ROWCOUNT;
UPDATE t SET Z = b.Z, UpdatedBy = b.UpdatedBy, UpdatedDate = b.UpdatedDate FROM Master.ZonePoints t JOIN Master.Bak_ZonePoints_184 b ON b.PointID = t.PointID; SET @np = @@ROWCOUNT;
UPDATE t SET Z = b.Z, UpdatedBy = b.UpdatedBy, UpdatedDate = b.UpdatedDate FROM Master.ZoneFlowPoints t JOIN Master.Bak_ZoneFlowPoints_184 b ON b.FlowPointID = t.FlowPointID; SET @nf = @@ROWCOUNT;
UPDATE t SET Z = b.Z, Revision = t.Revision + 1, UpdatedBy = b.UpdatedBy, UpdatedDate = b.UpdatedDate FROM Master.ModelItems t JOIN Master.Bak_ModelItems_184 b ON b.ItemID = t.ItemID; SET @ni = @@ROWCOUNT;
UPDATE t SET Z = b.Z, UpdatedBy = b.UpdatedBy, UpdatedDate = b.UpdatedDate FROM Master.SystemPins t JOIN Master.Bak_SystemPins_184 b ON b.PinID = t.PinID; SET @ns = @@ROWCOUNT;
UPDATE t SET Revision = t.Revision + 1, UpdatedBy = b.UpdatedBy, UpdatedDate = b.UpdatedDate FROM Master.ZoneModels t JOIN Master.Bak_ZoneModels_184 b ON b.ZoneID = t.ZoneID;
IF @na <> (SELECT COUNT(*) FROM Master.Bak_ZoneAreas_184) OR @np <> (SELECT COUNT(*) FROM Master.Bak_ZonePoints_184) OR @nf <> (SELECT COUNT(*) FROM Master.Bak_ZoneFlowPoints_184)
   OR @ni <> (SELECT COUNT(*) FROM Master.Bak_ModelItems_184) OR @ns <> (SELECT COUNT(*) FROM Master.Bak_SystemPins_184)
BEGIN ROLLBACK; RAISERROR(N'count mismatch - nothing was changed', 16, 1); RETURN; END
EXEC sys.sp_dropextendedproperty @name = N'Script184', @level0type = N'SCHEMA', @level0name = N'Master', @level1type = N'TABLE', @level1name = N'ZoneModels';
INSERT INTO Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate)
VALUES ('2124', 'MASTER_ZONE_MODEL', CONCAT(N'UNDO WIDEN MAIN AISLE: AREAS ', @na, N' | POINTS ', @np, N' | FLOW POINTS ', @nf, N' | MODEL ITEMS ', @ni, N' | SYSTEM PINS ', @ns, N' (script 184 rollback)'), N'MODEL LINE', GETDATE());
SELECT @@SERVERNAME AS DbServer, @na AS Areas, @np AS Points, @nf AS FlowPoints, @ni AS ModelItems, @ns AS SystemPins, @Commit AS Committed;
IF @Commit = 1 COMMIT; ELSE ROLLBACK;
