-- ============================================================================
-- 179_Model_Item_Height.sql : MASTER DATA > MODEL LINE > LAYOUT - ความสูงของของที่วางซ้อน (CHR-Nexus only)
--   นนท์ ขอ: พาเลท / กล่อง / กล่องซ้อน / ถังเหล็ก ที่ลากมาวางที่เดียวกันต้องซ้อนกันขึ้นไปได้เรื่อย ๆ และบันทึกความสูงไว้
--   เปลี่ยนอะไร: เพิ่มคอลัมน์ Y FLOAT NOT NULL DEFAULT 0 ใน Master.ModelItems (script 174) + CHECK 0 ถึง 20 · add-only แถวเดิมได้ค่า 0 (อยู่บนพื้นเหมือนเดิม)
--     Y = ความสูงจากพื้นถึงใต้ชิ้นนั้น (เมตร) · หน้าจอจำกัดกองสูงไม่เกิน 8 เมตร · API ตรวจ 0 ถึง 20 ให้อีกชั้น
--   วิธีใช้ซ้ำ: รันกับ CHR-Nexus ได้ทุกเครื่อง (.56 และ local) รันซ้ำได้ (มีคอลัมน์แล้วข้าม)
--            @Commit = 0 -> dry-run (เพิ่มแล้ว ROLLBACK) · ตั้ง @Commit = 1 แล้วรันอีกครั้ง = เพิ่มจริง
--   Rollback: 179_Model_Item_Height_rollback.sql (ลบคอลัมน์ ของที่ซ้อนกันอยู่กลับลงไปอยู่บนพื้นที่เดียวกันทั้งหมด)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR OBJECT_ID(N'Master.ModelItems', N'U') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database after script 174 - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
DECLARE @existed BIT = CASE WHEN COL_LENGTH(N'Master.ModelItems', N'Y') IS NULL THEN 0 ELSE 1 END, @before INT = (SELECT COUNT(*) FROM Master.ModelItems), @floor INT;
BEGIN TRAN;
IF @existed = 0
    ALTER TABLE Master.ModelItems ADD Y FLOAT NOT NULL   -- metres above the floor, 0 = on the floor
        CONSTRAINT DF_ModelItems_Y DEFAULT (0) CONSTRAINT CK_ModelItems_Y CHECK (Y BETWEEN 0 AND 20);
EXEC sp_executesql N'SELECT @n = COUNT(*) FROM Master.ModelItems WHERE Y = 0;', N'@n INT OUTPUT', @n = @floor OUTPUT;
SELECT @existed AS column_existed_before, @before AS items_before, (SELECT COUNT(*) FROM Master.ModelItems) AS items_after, @floor AS items_on_floor;
IF @Commit = 1 BEGIN COMMIT; PRINT N'179 COMMITTED: Master.ModelItems.Y ready'; END
ELSE BEGIN ROLLBACK; PRINT N'179 DRY-RUN - rolled back (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
