-- ============================================================================
-- 172_System_Pins.sql : MD LINE - SYSTEM - หมุดระบบบนโมเดลโรงงาน (CHR-Nexus only)
--   นนท์ ขอ: หน้าเลือกระบบบน Model Line ให้ปักหมุด "ระบบ" ลงบนจุดของโมเดล (พื้น / อาคาร / เครื่อง) แล้วกดหมุดเพื่อเปิดระบบนั้น · ทุกคนเห็นชุดหมุดเดียวกัน
--   เปลี่ยนอะไร: ตารางใหม่ 1 ตาราง Master.SystemPins (add-only) · ไม่ INSERT / UPDATE / DELETE แถวเดิมของตารางอื่น
--     PinID = รหัสหมุด · SystemKey = รหัสระบบ (เช่น master, pc, store) ตรงกับการ์ดในหน้า /systems · X, Y, Z = ตำแหน่งบนโมเดล (เมตร, Y = ความสูง)
--     1 ระบบมีได้หลายหมุด · 1 หมุดมี 1 ระบบ · API จำกัดสูงสุด 60 หมุด
--     ตอนสร้างตารางครั้งแรก มีแถวตัวอย่าง 1 แถว: SystemKey master ที่อาคาร CANTEEN (ตามรูปของนนท์) · รันซ้ำ = ไม่เพิ่ม ไม่แก้
--   วิธีใช้ซ้ำ: รันกับ CHR-Nexus ได้ทุกเครื่อง (.56 และ local) รันซ้ำได้ (ตารางที่มีแล้วข้าม)
--            @Commit = 0 -> dry-run (สร้างแล้ว ROLLBACK แสดงจำนวน) · ตั้ง @Commit = 1 แล้วรันอีกครั้ง = สร้างจริง
--   Rollback: 172_System_Pins_rollback.sql (ทิ้งตารางนี้ = หมุดที่ปักไว้หายหมด)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus'
BEGIN RAISERROR(N'Run on CHR-Nexus - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
DECLARE @existed BIT = CASE WHEN OBJECT_ID(N'Master.SystemPins', N'U') IS NULL THEN 0 ELSE 1 END;
BEGIN TRAN;

IF @existed = 0
BEGIN
    CREATE TABLE Master.SystemPins
    (
        PinID       INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_SystemPins PRIMARY KEY,
        SystemKey   NVARCHAR(40)  NOT NULL,
        X           FLOAT         NOT NULL,          -- metres, +X = true west, +Z = true north (model-line/catalog.ts)
        Y           FLOAT         NOT NULL CONSTRAINT DF_SystemPins_Y DEFAULT (0),   -- height
        Z           FLOAT         NOT NULL,
        CreatedBy   NVARCHAR(50)  NULL,
        CreatedDate DATETIME      NOT NULL CONSTRAINT DF_SystemPins_Created DEFAULT (GETDATE()),
        UpdatedBy   NVARCHAR(50)  NULL,
        UpdatedDate DATETIME      NOT NULL CONSTRAINT DF_SystemPins_Updated DEFAULT (GETDATE()),
        CONSTRAINT CK_SystemPins_Key CHECK (LEN(SystemKey) BETWEEN 1 AND 40),
        CONSTRAINT CK_SystemPins_Pos CHECK (X BETWEEN -200 AND 500 AND Z BETWEEN -200 AND 500 AND Y BETWEEN 0 AND 60)
    );
    CREATE INDEX IX_SystemPins_Key ON Master.SystemPins (SystemKey);
END
-- dynamic SQL: the table does not exist at compile time of this batch
IF @existed = 0
    EXEC (N'INSERT INTO Master.SystemPins (SystemKey, X, Y, Z, CreatedBy, UpdatedBy) VALUES (N''master'', -38.6, 7, -74, N''script172'', N''script172'')');

SELECT @existed AS table_existed_before, (SELECT COUNT(*) FROM Master.SystemPins) AS pins_after;

IF @Commit = 1 BEGIN COMMIT; PRINT N'172 COMMITTED: Master.SystemPins ready'; END
ELSE BEGIN ROLLBACK; PRINT N'172 DRY-RUN - rolled back (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
