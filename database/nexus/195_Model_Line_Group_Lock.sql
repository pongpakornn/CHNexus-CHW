-- ============================================================================
-- 195_Model_Line_Group_Lock.sql : MASTER DATA > MODEL LINE > LAYOUT - จัดกลุ่ม / ล็อก / สีกล่อง + ป้ายลูกค้า / เลข NBT (CHR-Nexus only)
--   นนท์ ขอ: (1) Group (CTRL+G, Shift คลิกเลือกหลายชิ้น ลากไปเป็นกลุ่ม) และ Un Group ชุดที่เคยเป็นก้อนเดียว (รั้ว ราวท่อ ...)
--            (2) LOCK ตำแหน่ง - กด Lock แล้วย้ายไม่ได้
--            (3) เปลี่ยนสีกล่อง / พาเลทสีดำได้ + กล่องเลือก CHR หรือ CHR-<รหัสลูกค้า> · พาเลท NBT แสดงเลข (No.136 ...)
--            (4) รูปตัวอย่างของเครื่องมือที่บันทึกเอง (ไม่ต้องแก้ DB: เก็บเป็นไฟล์ TL_<ToolID>.png ข้าง TL_<ToolID>.glb ในโฟลเดอร์ "3D Machine Model")
--   เปลี่ยนอะไร (add-only ไม่แตะแถวเดิม):
--     A) Master.ModelItems (script 174) เพิ่ม 3 คอลัมน์
--          GroupID  NVARCHAR(40) NULL = รหัสกลุ่ม (ชิ้นที่มีรหัสเดียวกันย้ายไปด้วยกัน) · '' = ผู้ใช้ Un Group ชุดที่เป็นกลุ่มตั้งต้น · NULL = ตามค่าตั้งต้น
--          IsLocked BIT NOT NULL DEFAULT 0 = 1 ล็อกตำแหน่ง ย้าย / หมุนไม่ได้
--          Label    NVARCHAR(40) NULL = ข้อความบนป้าย (รหัสลูกค้าบนกล่อง หรือ เลขพาเลท NBT)
--     B) CK_ModelItems_Color (script 194) ขยายให้รับ BLACK / GREY เพิ่ม (ค่าเดิม 7 ค่ายังใช้ได้ทั้งหมด) · ตอนนี้สีใช้กับของทุกชิ้น ไม่ใช่แค่กรอบ / เส้นบนพื้น
--   ยังไม่รัน script นี้: หน้า LAYOUT ใช้ได้เหมือนเดิม เพียงแต่ GROUP / LOCK / ป้าย / สี BLACK GREY บันทึกไม่ได้
--   วิธีใช้ซ้ำ: รันกับ CHR-Nexus ได้ทุกเครื่อง (.56 และ local) หลัง script 194 · รันซ้ำได้ (ของที่มีแล้วข้าม)
--            @Commit = 0 -> dry-run (เพิ่มแล้ว ROLLBACK แสดงจำนวน) · ตั้ง @Commit = 1 แล้วรันอีกครั้ง = เพิ่มจริง
--   Rollback: 195_Model_Line_Group_Lock_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR COL_LENGTH(N'Master.ModelItems', N'Color') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database after script 194 - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
DECLARE @cols BIT = CASE WHEN COL_LENGTH(N'Master.ModelItems', N'IsLocked') IS NULL THEN 0 ELSE 1 END,
        @wide BIT = CASE WHEN EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_ModelItems_Color' AND definition LIKE N'%GREY%') THEN 1 ELSE 0 END,
        @before INT = (SELECT COUNT(*) FROM Master.ModelItems);
BEGIN TRAN;

IF @cols = 0
    ALTER TABLE Master.ModelItems ADD
        GroupID  NVARCHAR(40) NULL CONSTRAINT CK_ModelItems_GroupID CHECK (GroupID NOT LIKE N'%[^A-Za-z0-9_.-]%'),       -- '' = ungrouped by the user
        IsLocked BIT          NOT NULL CONSTRAINT DF_ModelItems_IsLocked DEFAULT (0),
        Label    NVARCHAR(40) NULL CONSTRAINT CK_ModelItems_Label CHECK (LEN(Label) >= 1 AND Label NOT LIKE N'%[^A-Za-z0-9 ./#()_-]%');   -- customer code / NBT number

-- superset only: every value the old CHECK allowed is still allowed
IF @wide = 0
BEGIN
    IF OBJECT_ID(N'Master.CK_ModelItems_Color', N'C') IS NOT NULL ALTER TABLE Master.ModelItems DROP CONSTRAINT CK_ModelItems_Color;
    ALTER TABLE Master.ModelItems ADD CONSTRAINT CK_ModelItems_Color
        CHECK (Color IN (N'YELLOW', N'ORANGE', N'WHITE', N'RED', N'BLUE', N'GREEN', N'HAZARD', N'BLACK', N'GREY'));
END

SELECT @cols AS columns_existed_before, @wide AS color_check_wide_before, @before AS items_before,
       (SELECT COUNT(*) FROM Master.ModelItems) AS items_after;

IF @Commit = 1 BEGIN COMMIT; PRINT N'195 COMMITTED: Master.ModelItems GroupID / IsLocked / Label + Color BLACK / GREY ready'; END
ELSE BEGIN ROLLBACK; PRINT N'195 DRY-RUN - rolled back (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
