-- ============================================================================
-- 196_Model_Line_Floor_Fill.sql : MASTER DATA > MODEL LINE > LAYOUT - พื้นที่ระบายสีเอง (CHR-Nexus only)
--   นนท์ ขอ: ระบายพื้นที่บนพื้นโรงงานเองได้ (เหมือนทางเดินสีฟ้าขอบครีม) - ปรับกว้าง x ยาวได้ เลือกสีได้ ขอบเลือกหนาได้หรือไม่มีขอบ
--   เปลี่ยนอะไร (add-only ไม่แตะแถวเดิม):
--     CK_ModelItems_Color (script 195) ขยายให้รับ WALKWAY เพิ่ม (ค่าเดิม 9 ค่ายังใช้ได้ทั้งหมด) · WALKWAY = สีฟ้าขอบครีม ใช้กับของบนพื้นเท่านั้น
--     ไม่มีคอลัมน์ใหม่: พื้นที่ = แถวใน Master.ModelItems ที่ FileName = FLOOR_FILL.glb ใช้ W / D (กว้าง x ยาว 0.2-60 ม.) / LineW (ขอบ 0.03-1 ม. หรือ NULL = ไม่มีขอบ) / Color
--   ยังไม่รัน script นี้: หน้า LAYOUT ใช้ได้เหมือนเดิม เพียงแต่บันทึกสี WALKWAY ไม่ได้ (API แจ้งเป็นข้อความไทย)
--   วิธีใช้ซ้ำ: รันกับ CHR-Nexus ได้ทุกเครื่อง (.56 และ local) หลัง script 195 · รันซ้ำได้ (มีแล้วข้าม)
--            @Commit = 0 -> dry-run (เพิ่มแล้ว ROLLBACK แสดงจำนวน) · ตั้ง @Commit = 1 แล้วรันอีกครั้ง = เพิ่มจริง
--   Rollback: 196_Model_Line_Floor_Fill_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR COL_LENGTH(N'Master.ModelItems', N'IsLocked') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database after script 195 - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
DECLARE @wide BIT = CASE WHEN EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_ModelItems_Color' AND definition LIKE N'%WALKWAY%') THEN 1 ELSE 0 END,
        @before INT = (SELECT COUNT(*) FROM Master.ModelItems);
BEGIN TRAN;

-- superset only: every value the old CHECK allowed is still allowed
IF @wide = 0
BEGIN
    IF OBJECT_ID(N'Master.CK_ModelItems_Color', N'C') IS NOT NULL ALTER TABLE Master.ModelItems DROP CONSTRAINT CK_ModelItems_Color;
    ALTER TABLE Master.ModelItems ADD CONSTRAINT CK_ModelItems_Color
        CHECK (Color IN (N'YELLOW', N'ORANGE', N'WHITE', N'RED', N'BLUE', N'GREEN', N'HAZARD', N'BLACK', N'GREY', N'WALKWAY'));
END

SELECT @wide AS color_check_wide_before, @before AS items_before, (SELECT COUNT(*) FROM Master.ModelItems) AS items_after;

IF @Commit = 1 BEGIN COMMIT; PRINT N'196 COMMITTED: Color WALKWAY ready (floor fill)'; END
ELSE BEGIN ROLLBACK; PRINT N'196 DRY-RUN - rolled back (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
