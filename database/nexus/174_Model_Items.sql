-- ============================================================================
-- 174_Model_Items.sql : MD LINE - MODEL - ย้าย / หมุน / ซ่อน เครื่องในโมเดลโรงงาน และเพิ่มเครื่อง / อุปกรณ์ใหม่ (CHR-Nexus only)
--   นนท์ ขอ: โมเดลโรงงาน 3 มิติแก้ไขได้ - ย้าย / หมุน / เอาออก เครื่องของ catalog ที่มากับโค้ด (frontend catalog.ts) และเพิ่มเครื่อง / อุปกรณ์ใหม่
--   เปลี่ยนอะไร: ตารางใหม่ 1 ตาราง Master.ModelItems (add-only) · เก็บเฉพาะ "ส่วนต่าง" จาก catalog · ไม่ INSERT / UPDATE / DELETE แถวเดิมของตารางอื่น
--     ModelID = รหัสในโมเดล (UNIQUE) · FileName NULL = เครื่องของ catalog ที่ถูกย้าย / ซ่อน, มีค่า = ของที่เพิ่มเอง (ไฟล์ .glb)
--     ItemName = ชื่อของที่เพิ่ม (ต้องมีเมื่อมี FileName) · X, Z = ตำแหน่ง (เมตร) · RotY = หมุน (องศา) · IsHidden = ซ่อนเครื่องของ catalog (ใช้ได้เฉพาะ FileName IS NULL)
--     Revision = เลขรุ่นกันบันทึกชนกัน · ลบแถว = ของที่เพิ่มหายไป / เครื่อง catalog กลับที่เดิม · API จำกัดของที่เพิ่มรวมสูงสุด 500
--     ไม่มีแถวตัวอย่าง (ตารางว่างตอนสร้าง)
--   วิธีใช้ซ้ำ: รันกับ CHR-Nexus ได้ทุกเครื่อง (.56 และ local) รันซ้ำได้ (ตารางที่มีแล้วข้าม)
--            @Commit = 0 -> dry-run (สร้างแล้ว ROLLBACK แสดงจำนวน) · ตั้ง @Commit = 1 แล้วรันอีกครั้ง = สร้างจริง
--   Rollback: 174_Model_Items_rollback.sql (ทิ้งตารางนี้ = การย้าย / ของที่เพิ่มบนโมเดลหายหมด)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%'
BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
DECLARE @existed BIT = CASE WHEN OBJECT_ID(N'Master.ModelItems', N'U') IS NULL THEN 0 ELSE 1 END;
BEGIN TRAN;

IF @existed = 0
BEGIN
    CREATE TABLE Master.ModelItems
    (
        ItemID      INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_ModelItems PRIMARY KEY,
        ModelID     NVARCHAR(80)  NOT NULL,
        FileName    NVARCHAR(120) NULL,              -- NULL = catalog machine moved / hidden · set = added item using that GLB
        ItemName    NVARCHAR(100) NULL,
        X           FLOAT         NOT NULL,          -- metres, +X = true west, +Z = true north (model-line/catalog.ts)
        Z           FLOAT         NOT NULL,
        RotY        FLOAT         NOT NULL CONSTRAINT DF_ModelItems_RotY DEFAULT (0),   -- degrees
        IsHidden    BIT           NOT NULL CONSTRAINT DF_ModelItems_Hidden DEFAULT (0),
        Revision    INT           NOT NULL CONSTRAINT DF_ModelItems_Rev DEFAULT (1),
        CreatedBy   NVARCHAR(50)  NULL,
        CreatedDate DATETIME      NOT NULL CONSTRAINT DF_ModelItems_Created DEFAULT (GETDATE()),
        UpdatedBy   NVARCHAR(50)  NULL,
        UpdatedDate DATETIME      NOT NULL CONSTRAINT DF_ModelItems_Updated DEFAULT (GETDATE()),
        CONSTRAINT UX_ModelItems_ModelID UNIQUE (ModelID),
        CONSTRAINT CK_ModelItems_ModelID CHECK (LEN(ModelID) BETWEEN 1 AND 80),
        CONSTRAINT CK_ModelItems_Name CHECK (FileName IS NULL OR LEN(ItemName) > 0),
        CONSTRAINT CK_ModelItems_Hidden CHECK (IsHidden = 0 OR FileName IS NULL),
        CONSTRAINT CK_ModelItems_Pos CHECK (X BETWEEN -200 AND 500 AND Z BETWEEN -200 AND 500 AND RotY >= 0 AND RotY < 360)
    );
END

SELECT @existed AS table_existed_before, (SELECT COUNT(*) FROM Master.ModelItems) AS items_after;

IF @Commit = 1 BEGIN COMMIT; PRINT N'174 COMMITTED: Master.ModelItems ready'; END
ELSE BEGIN ROLLBACK; PRINT N'174 DRY-RUN - rolled back (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
