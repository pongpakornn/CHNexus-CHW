-- ============================================================================
-- 178_Zone_Area_Shape.sql : MASTER DATA > MODEL LINE - รูปทรงของพื้นที่ (เอียง / โค้ง / หมุน) (CHR-Nexus only)
--   นนท์ ขอ: กรอบพื้นที่ของ ZONE และ SUB ZONE (Master.ZoneAreas) ต้องเอียง โค้ง หมุนได้ ไม่ใช่สี่เหลี่ยมตรงอย่างเดียว
--   เปลี่ยนอะไร: เพิ่มคอลัมน์ Shape NVARCHAR(1000) NULL ใน Master.ZoneAreas (script 171/175) · add-only ไม่แตะแถวเดิม
--     Shape = JSON [[x,z,bend],...] มุม 3-12 มุมเรียงตามลำดับ, bend = เมตรที่กลางเส้นขอบถึงมุมถัดไปถูกดันออกด้านข้าง (0 = ตรง)
--     Shape NULL = สี่เหลี่ยมตรง X0..Z1 เหมือนเดิม · มี Shape: X0..Z1 = กรอบสี่เหลี่ยมที่ล้อมรอบรูปทรง (API คำนวณให้ทุกครั้งที่บันทึก)
--     API ตรวจให้: มุมครบ/ตัวเลขถูกต้อง, เส้นไม่ตัดกันเอง, พื้นที่ >= 0.25 ตร.ม., SUB ZONE ต้องอยู่ในพื้นที่ของ ZONE
--   วิธีใช้ซ้ำ: รันกับ CHR-Nexus ได้ทุกเครื่อง (.56 และ local) รันซ้ำได้ (มีคอลัมน์แล้วข้าม)
--            @Commit = 0 -> dry-run (เพิ่มแล้ว ROLLBACK) · ตั้ง @Commit = 1 แล้วรันอีกครั้ง = เพิ่มจริง
--   Rollback: 178_Zone_Area_Shape_rollback.sql (ลบคอลัมน์ รูปทรงหาย กรอบทุกอันกลับเป็นสี่เหลี่ยม X0..Z1 ที่ล้อมรอบรูปเดิม)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR OBJECT_ID(N'Master.ZoneAreas', N'U') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database after script 171 - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
DECLARE @existed BIT = CASE WHEN COL_LENGTH(N'Master.ZoneAreas', N'Shape') IS NULL THEN 0 ELSE 1 END, @before INT = (SELECT COUNT(*) FROM Master.ZoneAreas);
BEGIN TRAN;
IF @existed = 0 ALTER TABLE Master.ZoneAreas ADD Shape NVARCHAR(1000) NULL;   -- NULL = plain rectangle X0..Z1, set = JSON [[x,z,bend],...]
SELECT @existed AS column_existed_before, COL_LENGTH(N'Master.ZoneAreas', N'Shape') / 2 AS shape_max_chars, @before AS areas_before, (SELECT COUNT(*) FROM Master.ZoneAreas) AS areas_after;
IF @Commit = 1 BEGIN COMMIT; PRINT N'178 COMMITTED: Master.ZoneAreas.Shape ready'; END
ELSE BEGIN ROLLBACK; PRINT N'178 DRY-RUN - rolled back (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
