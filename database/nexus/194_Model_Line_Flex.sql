-- ============================================================================
-- 194_Model_Line_Flex.sql : MASTER DATA > MODEL LINE > LAYOUT - กรอบ / เส้นบนพื้นปรับขนาดเปลี่ยนสีได้ + เครื่องมือที่เพิ่มเอง (CHR-Nexus only)
--   นนท์ ขอ: (1) กรอบสี่เหลี่ยม / เส้นบนพื้น (ที่จอดรถ ฯลฯ) สร้างเอง ย้าย ขยาย เปลี่ยนสี ปรับความหนาเส้นได้
--            (2) เพิ่มเครื่องมือใหม่ด้วยไฟล์ .glb (IMPORT GLB) ให้ทุกคนลากไปวางได้
--            (3) ของที่วางอยู่ในโรงงาน (พาเลท คอยล์ ถัง ...) บันทึกเป็นเครื่องมือได้ (SAVE AS TOOL)
--   เปลี่ยนอะไร (add-only ไม่แตะแถวเดิม):
--     A) Master.ModelItems (script 174) เพิ่ม 4 คอลัมน์ NULL ได้ - มีค่าเฉพาะแถวที่ FileName = FLOOR_FRAME.glb / FLOOR_LINE.glb
--          W = กว้าง หรือ ความยาวเส้น (เมตร 0.2 ถึง 60) · D = ลึก (เมตร 0.2 ถึง 60, เส้น = NULL)
--          LineW = ความหนาเส้น (เมตร 0.03 ถึง 1) · Color = YELLOW / ORANGE / WHITE / RED / BLUE / GREEN / HAZARD (ดำสลับเหลือง)
--     B) ตารางใหม่ Master.ModelTools = เครื่องมือที่เพิ่มเองในกล่องเครื่องมือ (ตารางว่างตอนสร้าง)
--          ToolName = ชื่ออังกฤษตัวพิมพ์ใหญ่ (UNIQUE) · ToolNameTh = ชื่อไทย
--          SourceID NULL = ไฟล์ .glb ที่อัปโหลด (เก็บเป็น TL_<ToolID>.glb ในโฟลเดอร์ "3D Machine Model") · มีค่า = รหัสของในโรงงาน (FX-...) ที่บันทึกเป็นเครื่องมือ
--          Bounds = กล่องของโมเดล [minX,minY,minZ,maxX,maxY,maxZ] เมตร · Tris = จำนวนสามเหลี่ยม · CreatedBy = คนเพิ่ม (ลบได้เฉพาะคนเพิ่ม / admin)
--   ยังไม่รัน script นี้: หน้า LAYOUT ใช้ได้เหมือนเดิม เพียงแต่ FLOOR FRAME / FLOOR LINE / IMPORT GLB / SAVE AS TOOL ถูกซ่อน (คัดลอกของในโรงงานใช้ได้เลย ไม่ต้องรอ script)
--   วิธีใช้ซ้ำ: รันกับ CHR-Nexus ได้ทุกเครื่อง (.56 และ local) รันซ้ำได้ (ของที่มีแล้วข้าม)
--            @Commit = 0 -> dry-run (เพิ่มแล้ว ROLLBACK แสดงจำนวน) · ตั้ง @Commit = 1 แล้วรันอีกครั้ง = เพิ่มจริง
--   Rollback: 194_Model_Line_Flex_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR OBJECT_ID(N'Master.ModelItems', N'U') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database after script 174 - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
DECLARE @cols BIT = CASE WHEN COL_LENGTH(N'Master.ModelItems', N'LineW') IS NULL THEN 0 ELSE 1 END,
        @tools BIT = CASE WHEN OBJECT_ID(N'Master.ModelTools', N'U') IS NULL THEN 0 ELSE 1 END,
        @before INT = (SELECT COUNT(*) FROM Master.ModelItems);
BEGIN TRAN;

IF @cols = 0
    ALTER TABLE Master.ModelItems ADD
        W     FLOAT        NULL CONSTRAINT CK_ModelItems_W CHECK (W BETWEEN 0.2 AND 60),            -- metres: width of a floor frame / length of a floor line
        D     FLOAT        NULL CONSTRAINT CK_ModelItems_D CHECK (D BETWEEN 0.2 AND 60),            -- metres: depth of a floor frame, NULL = a line
        LineW FLOAT        NULL CONSTRAINT CK_ModelItems_LineW CHECK (LineW BETWEEN 0.03 AND 1),    -- metres: width of the painted line
        Color NVARCHAR(20) NULL CONSTRAINT CK_ModelItems_Color CHECK (Color IN (N'YELLOW', N'ORANGE', N'WHITE', N'RED', N'BLUE', N'GREEN', N'HAZARD'));

IF @tools = 0
    CREATE TABLE Master.ModelTools
    (
        ToolID      INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_ModelTools PRIMARY KEY,
        ToolName    NVARCHAR(40)  NOT NULL,          -- UPPERCASE English, shown in the toolbox
        ToolNameTh  NVARCHAR(100) NOT NULL,
        SourceID    NVARCHAR(80)  NULL,              -- NULL = uploaded file TL_<ToolID>.glb · set = id of the plant prop (FX-...) this tool draws
        Bounds      NVARCHAR(200) NULL,              -- uploaded file: [minX,minY,minZ,maxX,maxY,maxZ] metres
        Tris        INT           NOT NULL CONSTRAINT DF_ModelTools_Tris DEFAULT (0),
        CreatedBy   NVARCHAR(50)  NULL,
        CreatedDate DATETIME      NOT NULL CONSTRAINT DF_ModelTools_Created DEFAULT (GETDATE()),
        UpdatedBy   NVARCHAR(50)  NULL,
        UpdatedDate DATETIME      NOT NULL CONSTRAINT DF_ModelTools_Updated DEFAULT (GETDATE()),
        CONSTRAINT UX_ModelTools_Name UNIQUE (ToolName),
        CONSTRAINT CK_ModelTools_Name CHECK (LEN(ToolName) > 0 AND LEN(ToolNameTh) > 0),
        CONSTRAINT CK_ModelTools_File CHECK (SourceID IS NOT NULL OR Bounds IS NOT NULL)
    );

SELECT @cols AS columns_existed_before, @tools AS tools_table_existed_before, @before AS items_before,
       (SELECT COUNT(*) FROM Master.ModelItems) AS items_after, (SELECT COUNT(*) FROM Master.ModelTools) AS tools_after;

IF @Commit = 1 BEGIN COMMIT; PRINT N'194 COMMITTED: Master.ModelItems W / D / LineW / Color + Master.ModelTools ready'; END
ELSE BEGIN ROLLBACK; PRINT N'194 DRY-RUN - rolled back (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
