-- ============================================================================
-- 197_Model_Line_Structures.sql : MASTER DATA > MODEL LINE > LAYOUT - ลายเส้น / ขนาดป้ายพื้น / ลำดับชั้นพื้น / ชั้น 2 + บันได (CHR-Nexus only)
--   นนท์ ขอ: เลือกลายเส้นได้ (ทึบ / ประ / ขาวแดง / เหลืองดำ) · ย่อ-ขยายป้ายบนพื้นได้ · เลือกว่าพื้นอันไหนอยู่บน-ล่าง ·
--            สร้างชั้น 2 (MEZZANINE) และบันไดเองได้ (บันไดวางบนชั้น 2 แล้วเจาะรูพื้นให้) · แก้สีพื้น / เส้นเดิมของโรงงานได้
--   เปลี่ยนอะไร (add-only ไม่แตะแถวเดิม): Master.ModelItems เพิ่ม 4 คอลัมน์ ทั้งหมดเป็น NULL ได้ (แถวเดิมเป็น NULL = ใช้ค่าปกติ)
--     LineStyle NVARCHAR(10) : SOLID / DASH / REDWHITE / HAZARD (เฉพาะ FLOOR_LINE / FLOOR_FRAME / FLOOR_FILL)
--     Scale     FLOAT        : 0.25 - 4 (ย่อ / ขยายทั้งชิ้น)
--     Layer     INT          : -50 - 50 ลำดับการวาดพื้น (มาก = อยู่บน)
--     H         FLOAT        : 0.5 - 12 เมตร ความสูงของชั้น 2 / บันได (MEZZANINE.glb / STAIRS.glb)
--   ยังไม่รัน script นี้: หน้า LAYOUT ใช้ได้เหมือนเดิม เพียงแต่บันทึกลายเส้น / ขนาด / เลเยอร์ / ชั้น 2 / บันไดไม่ได้ (API แจ้งเป็นข้อความไทย)
--   วิธีใช้ซ้ำ: รันกับ CHR-Nexus ได้ทุกเครื่อง (.56 และ local) หลัง script 196 · รันซ้ำได้ (มีแล้วข้าม)
--            @Commit = 0 -> dry-run (เพิ่มแล้ว ROLLBACK แสดงจำนวน) · ตั้ง @Commit = 1 แล้วรันอีกครั้ง = เพิ่มจริง
--   Rollback: 197_Model_Line_Structures_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR COL_LENGTH(N'Master.ModelItems', N'IsLocked') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database after script 195/196 - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
DECLARE @cols BIT = CASE WHEN COL_LENGTH(N'Master.ModelItems', N'LineStyle') IS NULL THEN 0 ELSE 1 END,
        @before INT = (SELECT COUNT(*) FROM Master.ModelItems);
BEGIN TRAN;

IF @cols = 0
    ALTER TABLE Master.ModelItems ADD
        LineStyle NVARCHAR(10) NULL CONSTRAINT CK_ModelItems_LineStyle CHECK (LineStyle IN (N'SOLID', N'DASH', N'REDWHITE', N'HAZARD')),
        Scale     FLOAT        NULL CONSTRAINT CK_ModelItems_Scale     CHECK (Scale BETWEEN 0.25 AND 4),
        Layer     INT          NULL CONSTRAINT CK_ModelItems_Layer     CHECK (Layer BETWEEN -50 AND 50),
        H         FLOAT        NULL CONSTRAINT CK_ModelItems_H         CHECK (H BETWEEN 0.5 AND 12);

SELECT @cols AS columns_existed_before, @before AS items_before, (SELECT COUNT(*) FROM Master.ModelItems) AS items_after;

IF @Commit = 1 BEGIN COMMIT; PRINT N'197 COMMITTED: Master.ModelItems LineStyle / Scale / Layer / H ready'; END
ELSE BEGIN ROLLBACK; PRINT N'197 DRY-RUN - rolled back (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
