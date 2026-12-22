-- ============================================================================
-- 175_Zone_Sub_Areas.sql : MASTER DATA > MODEL LINE - SUB ZONE (กรอบย่อยมีชื่อ ภายในพื้นที่ของ ZONE) (CHR-Nexus only)
--   นนท์ ขอ: ใน 1 ZONE วาดกรอบย่อยแล้วตั้งชื่อได้ (SUB ZONE) เพื่อบอกว่าส่วนไหนของพื้นที่คืออะไร
--   เปลี่ยนอะไร: เพิ่มคอลัมน์ Name NVARCHAR(100) NULL ใน Master.ZoneAreas (script 171) · add-only ไม่แตะแถวเดิม
--     Name NULL = พื้นที่ของ ZONE เหมือนเดิม (ใช้หาว่าเครื่องไหนอยู่ใน ZONE) · มีชื่อ = SUB ZONE (ป้ายชื่ออย่างเดียว ไม่กำหนดเครื่อง)
--     API ตรวจให้: ชื่อไม่ซ้ำใน ZONE, กรอบย่อยต้องอยู่ในพื้นที่ของ ZONE (เผื่อ 5 ซม.)
--   วิธีใช้ซ้ำ: รันกับ CHR-Nexus ได้ทุกเครื่อง (.56 และ local) รันซ้ำได้ (มีคอลัมน์แล้วข้าม)
--            @Commit = 0 -> dry-run (เพิ่มแล้ว ROLLBACK) · ตั้ง @Commit = 1 แล้วรันอีกครั้ง = เพิ่มจริง
--   Rollback: 175_Zone_Sub_Areas_rollback.sql (กรอบ SUB ZONE ถูกลบทั้งกรอบ พื้นที่ของ ZONE อยู่ครบ)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR OBJECT_ID(N'Master.ZoneAreas', N'U') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database after script 171 - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
DECLARE @existed BIT = CASE WHEN COL_LENGTH(N'Master.ZoneAreas', N'Name') IS NULL THEN 0 ELSE 1 END, @before INT = (SELECT COUNT(*) FROM Master.ZoneAreas);
BEGIN TRAN;
IF @existed = 0 ALTER TABLE Master.ZoneAreas ADD Name NVARCHAR(100) NULL;   -- NULL = area of the zone, set = sub zone
SELECT @existed AS column_existed_before, COL_LENGTH(N'Master.ZoneAreas', N'Name') / 2 AS name_max_chars, @before AS areas_before, (SELECT COUNT(*) FROM Master.ZoneAreas) AS areas_after;
IF @Commit = 1 BEGIN COMMIT; PRINT N'175 COMMITTED: Master.ZoneAreas.Name ready'; END
ELSE BEGIN ROLLBACK; PRINT N'175 DRY-RUN - rolled back (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
