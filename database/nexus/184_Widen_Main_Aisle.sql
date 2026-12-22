-- ============================================================================
-- 184_Widen_Main_Aisle.sql : ขยับพิกัดที่บันทึกไว้ตามโมเดลโรงงานที่ขยายถนนกลาง 4.5 เมตร (CHR-Nexus only)
--   นนท์ ขอ (2026-12-17): หน้าเครื่อง ZONE B / C / J แคบเกินจริง ให้ขยายพื้นที่ถนนกลางตามหน้างาน · โมเดล 3 มิติทุกอย่างที่อยู่เหนือ z = -13.35 ขยับ +4.5
--   ทำอะไร: ค่า Z ที่มากกว่า @Cut บวก @By (ทิศใต้ของเส้นไม่ขยับ, X ไม่เปลี่ยน ยกเว้นกรอบของรูปทรงโค้งที่คำนวณใหม่)
--     Master.ZoneAreas      ทั้งกรอบอยู่เหนือเส้น = ขยับทั้งกรอบ (MOVE) · คร่อมเส้น = ขยายออก (GROW) · Shape ขยับทีละมุมแล้วคำนวณกรอบ X0..Z1 ใหม่แบบเดียวกับ API (ZoneShape.Box)
--                           ขอบที่เลยเส้นไม่เกิน @Snap เมตร ถือว่าเป็นของฝั่งที่กรอบส่วนใหญ่อยู่ (ขอบใต้ไม่กระโดดข้ามถนน)
--     Master.ZonePoints / ZoneFlowPoints / ModelItems / SystemPins  ดูที่จุดกลาง: Z > @Cut = ขยับ
--     Revision + 1 ของ ZONE และ ModelItems ที่โดน (หน้าที่เปิดค้างไว้ต้องโหลดใหม่ก่อนบันทึก) · จด Activity Log 1 แถว
--   สำรองแถวก่อนแก้: Master.Bak_ZoneAreas_184 / ZonePoints / ZoneFlowPoints / ZoneModels / ModelItems / SystemPins _184 (ลบทิ้งได้เมื่อยืนยันผลแล้ว)
--   รันได้ครั้งเดียว: จดเครื่องหมาย Script184 (extended property) ไว้ที่ตาราง Master.ZoneModels · ยังอยู่แม้ลบตาราง Bak แล้ว · rollback เอาออกให้
--   รันพร้อมลงโค้ดหน้าเว็บที่ขยายโมเดลแล้วเท่านั้น (plantWiden.json cut / by ต้องตรงกับ @Cut / @By) · ใช้ได้ทั้งฐานหลักและฐานเทส
--     สคริปต์ 180 / 183 เก็บพิกัดเก่า: ถ้าจะใช้ ต้องรันก่อน 184 ห้ามรันหลัง
--   ใช้ซ้ำ: เปลี่ยน @Cut, @By และเลข 184 ของตาราง Bak_ กับ Script184 (ทั้งสองไฟล์) · @Commit = 0 = dry-run ดูรายการ NEAR CUT ก่อนเสมอ, 1 = แก้จริง
--   ต้องมีสคริปต์ 171, 172, 174, 178 ก่อน · ย้อนกลับ: 184_Widen_Main_Aisle_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
DECLARE @Commit BIT = 0;
DECLARE @Cut FLOAT = -13.35, @By FLOAT = 4.5, @Snap FLOAT = 0.3, @Near FLOAT = 1.5, @Who NVARCHAR(50) = N'script 184';   -- @Near: rows this close to the cut are listed

IF DB_NAME() <> N'CHR-Nexus' OR COL_LENGTH(N'Master.ZoneAreas', N'Shape') IS NULL OR OBJECT_ID(N'Master.ModelItems', N'U') IS NULL OR OBJECT_ID(N'Master.SystemPins', N'U') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus after scripts 171, 172, 174, 178 - nothing was changed', 16, 1); RETURN; END
IF @By <= 0 BEGIN RAISERROR(N'@By must be more than 0 (use the rollback script to go back) - nothing was changed', 16, 1); RETURN; END

BEGIN TRAN;
-- same locks as the Model Line and layout saves, so no screen writes in between
DECLARE @lk INT, @lk2 INT;
EXEC @lk = sp_getapplock @Resource = N'Master.ZoneModels', @LockMode = N'Exclusive', @LockOwner = N'Transaction', @LockTimeout = 5000;
EXEC @lk2 = sp_getapplock @Resource = N'Master.ModelItems', @LockMode = N'Exclusive', @LockOwner = N'Transaction', @LockTimeout = 5000;
IF @lk < 0 OR @lk2 < 0 BEGIN ROLLBACK; RAISERROR(N'The model is being saved - try again', 16, 1); RETURN; END
IF EXISTS (SELECT 1 FROM sys.extended_properties WHERE class = 1 AND major_id = OBJECT_ID(N'Master.ZoneModels') AND minor_id = 0 AND name = N'Script184')
BEGIN ROLLBACK; RAISERROR(N'Script 184 was already run on this database - nothing was changed', 16, 1); RETURN; END
IF EXISTS (SELECT 1 FROM sys.tables WHERE schema_id = SCHEMA_ID(N'Master') AND name LIKE N'Bak[_]%[_]184')
BEGIN ROLLBACK; RAISERROR(N'Backup tables Bak_*_184 are still here - check them first, nothing was changed', 16, 1); RETURN; END

-- what each row does: STAY / MOVE / GROW (@Snap: an edge just over the line belongs to the side of the rest of the area)
SELECT AreaID, ZoneID, Name, X0, X1, Z0, Z1, Shape, X0 AS NX0, X1 AS NX1, Z0 AS NZ0, Z1 AS NZ1, Shape AS NShape,
       CASE WHEN Z1 <= @Cut THEN 'STAY' WHEN Z0 > @Cut THEN 'MOVE' WHEN Z1 - @Cut <= @Snap AND Z1 - @Cut <= @Cut - Z0 THEN 'STAY' WHEN @Cut - Z0 <= @Snap THEN 'MOVE' ELSE 'GROW' END AS Act
INTO #a FROM Master.ZoneAreas WITH (UPDLOCK, HOLDLOCK);
UPDATE #a SET NZ0 = CASE Act WHEN 'MOVE' THEN ROUND(Z0 + @By, 3) ELSE Z0 END, NZ1 = ROUND(Z1 + @By, 3) WHERE Act <> 'STAY';
-- corners [x, z, bend]
SELECT a.AreaID, CAST(j.[key] AS INT) AS i, CAST(JSON_VALUE(j.value, '$[0]') AS FLOAT) AS x, JSON_VALUE(j.value, '$[0]') AS tx, CAST(JSON_VALUE(j.value, '$[1]') AS FLOAT) AS z, JSON_VALUE(j.value, '$[1]') AS tz,
       CAST(JSON_VALUE(j.value, '$[2]') AS FLOAT) AS b, JSON_VALUE(j.value, '$[2]') AS tb, a.Act, COUNT(*) OVER (PARTITION BY a.AreaID) AS n
INTO #c FROM #a a CROSS APPLY OPENJSON(a.Shape) j WHERE a.Shape IS NOT NULL AND a.Act <> 'STAY';
UPDATE #c SET z = ROUND(z + @By, 3), tz = CONVERT(NVARCHAR(30), CAST(z + @By AS DECIMAL(9, 3))) WHERE Act = 'MOVE' OR z > @Cut;
UPDATE a SET NShape = s.js FROM #a a JOIN (SELECT AreaID, N'[' + STRING_AGG(CONCAT(N'[', tx, N',', tz, N',', tb, N']'), N',') WITHIN GROUP (ORDER BY i) + N']' AS js FROM #c GROUP BY AreaID) s ON s.AreaID = a.AreaID;
-- box around the outline, curves in 12 steps = ZoneShape.Box
UPDATE a SET NX0 = o.x0, NX1 = o.x1, NZ0 = o.z0, NZ1 = o.z1
FROM #a a JOIN (SELECT p.AreaID, ROUND(MIN(p.px), 2) AS x0, ROUND(MAX(p.px), 2) AS x1, ROUND(MIN(p.pz), 2) AS z0, ROUND(MAX(p.pz), 2) AS z1
                FROM (SELECT c.AreaID, c.x + (d.x - c.x) * t.t + (d.z - c.z) / l.l * 4 * c.b * t.t * (1 - t.t) AS px, c.z + (d.z - c.z) * t.t - (d.x - c.x) / l.l * 4 * c.b * t.t * (1 - t.t) AS pz
                      FROM #c c JOIN #c d ON d.AreaID = c.AreaID AND d.i = (c.i + 1) % c.n
                      CROSS APPLY (SELECT ISNULL(NULLIF(SQRT(SQUARE(d.x - c.x) + SQUARE(d.z - c.z)), 0), 1) AS l) l
                      CROSS JOIN (SELECT v / 12.0 AS t FROM (VALUES (0), (1), (2), (3), (4), (5), (6), (7), (8), (9), (10), (11)) v(v)) t) p GROUP BY p.AreaID) o ON o.AreaID = a.AreaID;

SELECT k.* INTO #p FROM (
    SELECT N'ZonePoints' AS T, p.PointID AS ID, p.ZoneID, p.PointName AS What, p.X, p.Z FROM Master.ZonePoints p WITH (UPDLOCK, HOLDLOCK)
    UNION ALL SELECT N'ZoneFlowPoints', p.FlowPointID, f.ZoneID, CONCAT(f.FlowName, N' #', p.Seq, N' ', p.ModelID), p.X, p.Z FROM Master.ZoneFlowPoints p WITH (UPDLOCK, HOLDLOCK) JOIN Master.ZoneFlows f ON f.FlowID = p.FlowID
    UNION ALL SELECT N'ModelItems', ItemID, NULL, CONCAT(ModelID, N' ', ItemName), X, Z FROM Master.ModelItems WITH (UPDLOCK, HOLDLOCK)
    UNION ALL SELECT N'SystemPins', PinID, NULL, SystemKey, X, Z FROM Master.SystemPins WITH (UPDLOCK, HOLDLOCK)) k;

-- backup of every row that is changed below
DECLARE @ba INT, @bp INT, @bf INT, @bz INT, @bi INT, @bs INT, @na INT, @np INT, @nf INT, @nz INT, @ni INT, @ns INT;
SELECT * INTO Master.Bak_ZoneAreas_184 FROM Master.ZoneAreas WHERE AreaID IN (SELECT AreaID FROM #a WHERE Act <> 'STAY'); SET @ba = @@ROWCOUNT;
SELECT * INTO Master.Bak_ZonePoints_184 FROM Master.ZonePoints WHERE Z > @Cut; SET @bp = @@ROWCOUNT;
SELECT * INTO Master.Bak_ZoneFlowPoints_184 FROM Master.ZoneFlowPoints WHERE Z > @Cut; SET @bf = @@ROWCOUNT;
SELECT * INTO Master.Bak_ModelItems_184 FROM Master.ModelItems WHERE Z > @Cut; SET @bi = @@ROWCOUNT;
SELECT * INTO Master.Bak_SystemPins_184 FROM Master.SystemPins WHERE Z > @Cut; SET @bs = @@ROWCOUNT;
SELECT * INTO Master.Bak_ZoneModels_184 FROM Master.ZoneModels WHERE ZoneID IN (SELECT ZoneID FROM #a WHERE Act <> 'STAY' UNION SELECT ZoneID FROM #p WHERE ZoneID IS NOT NULL AND Z > @Cut); SET @bz = @@ROWCOUNT;

UPDATE t SET X0 = a.NX0, X1 = a.NX1, Z0 = a.NZ0, Z1 = a.NZ1, Shape = a.NShape, UpdatedBy = @Who, UpdatedDate = GETDATE() FROM Master.ZoneAreas t JOIN #a a ON a.AreaID = t.AreaID WHERE a.Act <> 'STAY'; SET @na = @@ROWCOUNT;
UPDATE Master.ZonePoints SET Z = ROUND(Z + @By, 3), UpdatedBy = @Who, UpdatedDate = GETDATE() WHERE Z > @Cut; SET @np = @@ROWCOUNT;
UPDATE Master.ZoneFlowPoints SET Z = ROUND(Z + @By, 3), UpdatedBy = @Who, UpdatedDate = GETDATE() WHERE Z > @Cut; SET @nf = @@ROWCOUNT;
UPDATE Master.ModelItems SET Z = ROUND(Z + @By, 3), Revision = Revision + 1, UpdatedBy = @Who, UpdatedDate = GETDATE() WHERE Z > @Cut; SET @ni = @@ROWCOUNT;
UPDATE Master.SystemPins SET Z = ROUND(Z + @By, 3), UpdatedBy = @Who, UpdatedDate = GETDATE() WHERE Z > @Cut; SET @ns = @@ROWCOUNT;
UPDATE Master.ZoneModels SET Revision = Revision + 1, UpdatedBy = @Who, UpdatedDate = GETDATE() WHERE ZoneID IN (SELECT ZoneID FROM Master.Bak_ZoneModels_184); SET @nz = @@ROWCOUNT;

IF @na <> @ba OR @np <> @bp OR @nf <> @bf OR @ni <> @bi OR @ns <> @bs OR @nz <> @bz OR @np + @nf + @ni + @ns <> (SELECT COUNT(*) FROM #p WHERE Z > @Cut)
   OR EXISTS (SELECT 1 FROM #a WHERE Shape IS NOT NULL AND Act <> 'STAY' AND (NShape IS NULL OR ISJSON(NShape) = 0 OR LEN(NShape) > 1000))
BEGIN ROLLBACK; RAISERROR(N'count mismatch - nothing was changed', 16, 1); RETURN; END
DECLARE @mark NVARCHAR(200) = CONCAT(N'cut ', @Cut, N' by ', @By, N' at ', CONVERT(NVARCHAR(19), GETDATE(), 120));
EXEC sys.sp_addextendedproperty @name = N'Script184', @value = @mark, @level0type = N'SCHEMA', @level0name = N'Master', @level1type = N'TABLE', @level1name = N'ZoneModels';
INSERT INTO Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate)
VALUES ('2124', 'MASTER_ZONE_MODEL', CONCAT(N'WIDEN MAIN AISLE: CUT ', @Cut, N' BY ', @By, N' | AREAS ', @na, N' | POINTS ', @np, N' | FLOW POINTS ', @nf, N' | MODEL ITEMS ', @ni, N' | SYSTEM PINS ', @ns, N' | ZONES ', @nz, N' (script 184)'), N'MODEL LINE', GETDATE());

SELECT @@SERVERNAME AS DbServer, @na AS Areas, @np AS Points, @nf AS FlowPoints, @ni AS ModelItems, @ns AS SystemPins, @nz AS ZonesRevision, @Commit AS Committed;
SELECT a.Act, z.ZoneCode, a.Name AS SubZone, a.AreaID, a.Z0, a.Z1, a.NZ0, a.NZ1, a.X0, a.X1, a.NX0, a.NX1, a.Shape, a.NShape FROM #a a JOIN Master.ProductionZones z ON z.ZoneID = a.ZoneID WHERE a.Act <> 'STAY' ORDER BY z.ZoneCode, a.AreaID;
SELECT T, ID, What, X, Z, ROUND(Z + @By, 3) AS NZ FROM #p WHERE Z > @Cut ORDER BY T, ID;
-- NEAR CUT: check these by eye before @Commit = 1
SELECT N'NEAR CUT' AS Note, N'ZoneAreas' AS T, a.AreaID AS ID, CONCAT(z.ZoneCode, N' ', a.Name) AS What, e.Edge, e.v AS Z, ROUND(e.v - @Cut, 3) AS FromCut, a.Act
FROM #a a JOIN Master.ProductionZones z ON z.ZoneID = a.ZoneID CROSS APPLY (SELECT N'Z0' AS Edge, a.Z0 AS v UNION ALL SELECT N'Z1', a.Z1 UNION ALL SELECT CONCAT(N'CORNER ', CAST(j.[key] AS INT) + 1), CAST(JSON_VALUE(j.value, '$[1]') AS FLOAT) FROM OPENJSON(a.Shape) j) e WHERE ABS(e.v - @Cut) <= @Near
UNION ALL SELECT N'NEAR CUT', T, ID, What, N'CENTRE', Z, ROUND(Z - @Cut, 3), CASE WHEN Z > @Cut THEN 'MOVE' ELSE 'STAY' END FROM #p WHERE ABS(Z - @Cut) <= @Near
ORDER BY 2, 7;
IF @Commit = 1 COMMIT; ELSE ROLLBACK;
