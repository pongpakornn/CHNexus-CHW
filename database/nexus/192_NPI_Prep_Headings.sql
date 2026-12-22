-- ============================================================================
-- 192_NPI_Prep_Headings.sql : NPI - หัวข้อ Production Preparation ตาม Excel + สัญลักษณ์ต่อหัวข้อ (CHR-Nexus only)
--   นนท์ ขอ (PLAN-npi-2 ข้อ 3 + 9): หัวข้อ TOOLING / CV / SKK / 1A / MPT / QCS / SOP ให้ตรงกับชีตใน SPTTWebApp.xlsm
--     และแก้สี / รูปสัญลักษณ์ของแต่ละหัวข้อได้ที่หน้า TOOLING SETUP · สัญลักษณ์กลางใช้ตาม legend ของ SPTT Dashboard บริษัทพี่น้อง
--   เปลี่ยนอะไร:
--     1) สร้าง NPI.PrepHeadings (หัวข้อย่อยต่อ Milestone: กลุ่ม / ชื่อ / ลำดับ / มีช่อง PASS-NOT PASS / สีหัวคอลัมน์) และ
--        NPI.PrepHeadingSymbols (สัญลักษณ์เฉพาะหัวข้อ ไม่มีแถว = ใช้ NPI.StatusSymbols กลาง) · ใส่หัวข้อจาก Excel (สีหัวคอลัมน์ #FF0000 ตาม Excel)
--        หัวข้อเดิม PLAN / AUDIT (รุ่นแรก) = IsActive 0 (ซ่อน ข้อมูลเดิมไม่หาย) · COCHECK / DELIVERY ใช้ต่อ
--     2) NPI.Problems เพิ่ม IsDeleted (ลบแบบ soft ตามสิทธิ์ DELETE)
--     3) NPI.PrepItems เติมแถวที่ยังไม่มี (ชิ้นงานที่ไม่ถูกลบ x หัวข้อที่ใช้งาน) - INSERT อย่างเดียว ไม่แก้แถวเดิม
--     4) แก้ 5 แถวสัญลักษณ์กลางที่ script 191 ใส่ (เฉพาะที่ UpdatedBy = script191 = ยังไม่มีใครแก้บนหน้าจอ):
--        NOT_STARTED เทา PILL #D9D9D9 · ON_TIME เขียว CIRCLE #92D050 · AT_RISK เหลือง TRIANGLE #FFFF00 · DELAY แดง CIRCLE #FF0000 · COMPLETED เขียว CIRCLE #92D050
--        ก่อนแก้ copy ทั้งตารางไว้ที่ dbo.Bak_NPI_StatusSymbols_20261219 · CHECK รูปทรงเพิ่ม PILL
--   วิธีใช้ซ้ำ: รันหลัง 190 + 191 กับ CHR-Nexus ได้ทุกเครื่อง (.56 และ local) รันซ้ำได้ (ซ้ำ = ไม่เพิ่ม / ไม่แก้อะไร)
--            เพิ่มหัวข้อ: เพิ่มบรรทัด VALUES แล้วรันใหม่ หรือแก้ที่ NPI › TOOLING SETUP
--            @Commit = 0 -> dry-run (ทำแล้ว ROLLBACK แสดงจำนวน) · ตั้ง @Commit = 1 แล้วรันอีกครั้ง = ทำจริง
--   Rollback: 192_NPI_Prep_Headings_rollback.sql (คืนสัญลักษณ์จาก Bak_, ลบ 2 ตารางใหม่ + Problems.IsDeleted, PrepItems ที่เติมไว้ไม่ลบ)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF UPPER(DB_NAME()) NOT LIKE N'CHR-NEXUS%' OR OBJECT_ID(N'NPI.PrepItems', N'U') IS NULL OR NOT EXISTS (SELECT 1 FROM NPI.StatusSymbols)
BEGIN RAISERROR(N'Run on a CHR-Nexus database after 190 + 191 - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
DECLARE @heads INT = 0, @off INT = 0, @items INT = 0, @sym INT = 0, @bak INT = 0, @col INT = 0;
BEGIN TRAN;

-- 1) headings ---------------------------------------------------------------
IF OBJECT_ID(N'NPI.PrepHeadings', N'U') IS NULL
CREATE TABLE NPI.PrepHeadings (
    HeadingID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Npi_PrepHeadings PRIMARY KEY,
    Milestone VARCHAR(8)    NOT NULL CONSTRAINT CK_Npi_PrepHeadings_Milestone CHECK (Milestone IN ('TOOLING','CV','SKK','1A','MPT','QCS','SOP')),
    ItemKey   VARCHAR(12)   NOT NULL CONSTRAINT CK_Npi_PrepHeadings_Key CHECK (ItemKey NOT LIKE '%[^A-Z0-9_]%' AND LEN(ItemKey) > 0),
    GroupName NVARCHAR(100) NULL,
    Label     NVARCHAR(100) NOT NULL,
    SortNo    INT           NOT NULL CONSTRAINT DF_Npi_PrepHeadings_Sort DEFAULT 0,
    HasResult BIT           NOT NULL CONSTRAINT DF_Npi_PrepHeadings_Result DEFAULT 0,
    HeadColor CHAR(7)       NULL CONSTRAINT CK_Npi_PrepHeadings_Color CHECK (HeadColor LIKE '#[0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f]'),
    IsActive  BIT           NOT NULL CONSTRAINT DF_Npi_PrepHeadings_Active DEFAULT 1,
    CreatedBy NVARCHAR(50)  NULL,
    CreatedAt DATETIME      NOT NULL CONSTRAINT DF_Npi_PrepHeadings_Created DEFAULT GETDATE(),
    UpdatedBy NVARCHAR(50)  NULL,
    UpdatedAt DATETIME      NOT NULL CONSTRAINT DF_Npi_PrepHeadings_Updated DEFAULT GETDATE(),
    CONSTRAINT UX_Npi_PrepHeadings_Key UNIQUE (Milestone, ItemKey)
);

IF OBJECT_ID(N'NPI.PrepHeadingSymbols', N'U') IS NULL
CREATE TABLE NPI.PrepHeadingSymbols (
    HeadingID INT          NOT NULL CONSTRAINT FK_Npi_PrepHeadingSymbols_Heading REFERENCES NPI.PrepHeadings (HeadingID),
    Code      VARCHAR(12)  NOT NULL CONSTRAINT CK_Npi_PrepHeadingSymbols_Code CHECK (Code IN ('NOT_STARTED','ON_TIME','AT_RISK','DELAY','COMPLETED')),
    Shape     VARCHAR(10)  NOT NULL CONSTRAINT CK_Npi_PrepHeadingSymbols_Shape CHECK (Shape IN ('CIRCLE','TRIANGLE','SQUARE','DIAMOND','CROSS','PILL')),
    Color     CHAR(7)      NOT NULL CONSTRAINT CK_Npi_PrepHeadingSymbols_Color CHECK (Color LIKE '#[0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f]'),
    UpdatedBy NVARCHAR(50) NULL,
    UpdatedAt DATETIME     NOT NULL CONSTRAINT DF_Npi_PrepHeadingSymbols_Updated DEFAULT GETDATE(),
    CONSTRAINT PK_Npi_PrepHeadingSymbols PRIMARY KEY (HeadingID, Code)
);

-- Excel sheets Tooling / CV / SKK..SOP (npi-ref/sptt-sheets.txt:500-557). SortNo keeps the sheet column order.
DECLARE @h TABLE (Milestone VARCHAR(8), ItemKey VARCHAR(12), GroupName NVARCHAR(100), Label NVARCHAR(100), SortNo INT, HasResult BIT, IsActive BIT);
INSERT INTO @h VALUES
    ('TOOLING', 'DIE',       N'TOOLING EQUIPMENT', N'DIE',           10, 0, 1),
    ('TOOLING', 'JIG',       N'TOOLING EQUIPMENT', N'JIG',           20, 0, 1),
    ('TOOLING', 'CF',        N'TOOLING EQUIPMENT', N'C/F',           30, 0, 1),
    ('TOOLING', 'LAYOUT',    N'TOOLING EQUIPMENT', N'LINE LAYOUT',   40, 0, 1),
    ('TOOLING', 'MAT',       N'TOOLING EQUIPMENT', N'MATERIAL',      50, 0, 1),
    ('CV',      'PRESS_T0',  N'แผนการผลิต[OT]',    N'PRESS T0',      10, 0, 1),
    ('CV',      'PRESS_T1',  N'แผนการผลิต[OT]',    N'PRESS T1',      20, 0, 1),
    ('CV',      'PRESS_IMP', N'แผนการผลิต[OT]',    N'PRESS IMP.',    30, 0, 1),
    ('CV',      'ASSY_T1',   N'แผนการผลิต[OT]',    N'ASSEMBLY T1',   40, 0, 1),
    ('CV',      'ASSY_IMP',  N'แผนการผลิต[OT]',    N'ASSEMBLY IMP.', 50, 0, 1),
    ('CV',      'COCHECK',   N'PART CO-CHECK',     N'CO-CHECK',      60, 1, 1),
    ('CV',      'DELIVERY',  N'PART DELIVERY',     N'DELIVERY',      70, 0, 1),
    ('CV',      'PLAN',      N'(OLD)',             N'PLAN',         900, 0, 0),
    ('CV',      'AUDIT',     N'(OLD)',             N'AUDIT',        910, 0, 0);
INSERT INTO @h
SELECT m.M, i.K, CASE WHEN i.G = N'ACT' THEN CASE WHEN m.M = 'SKK' THEN N'LVPT ACTIVITY' ELSE N'HVPT ACTIVITY' END ELSE i.G END, i.L, i.S, i.R, i.A
FROM (VALUES ('SKK'), ('1A'), ('MPT'), ('QCS'), ('SOP')) m (M)
CROSS JOIN (VALUES
    ('LT',         N'แผนการผลิต[OT]', N'L/T',            10, 0, 1),
    ('IMP1',       N'แผนการผลิต[OT]', N'IMP.',           20, 0, 1),
    ('T1',         N'แผนการผลิต[OT]', N'T1',             30, 0, 1),
    ('IMP2',       N'แผนการผลิต[OT]', N'IMP. (2)',       40, 0, 1),
    ('DATA_ACC',   N'แผนการผลิต[OT]', N'DATA ACCURACY',  50, 1, 1),
    ('COCHECK',    N'PART CO-CHECK',  N'CO-CHECK',       60, 1, 1),
    ('DELIVERY',   N'PART DELIVERY',  N'DELIVERY',       70, 0, 1),
    ('SELF_AUDIT', N'ACT',            N'SELF AUDIT',     80, 0, 1),
    ('CUST_AUDIT', N'ACT',            N'CUSTOMER AUDIT', 90, 0, 1),
    ('RES_CAP',    N'RESULT',         N'CAPACITY',      100, 1, 1),
    ('RES_TOOL',   N'RESULT',         N'TOOLING',       110, 1, 1),
    ('RES_PROC',   N'RESULT',         N'PROCESS',       120, 1, 1),
    ('RES_QUAL',   N'RESULT',         N'QUALITY',       130, 1, 1),
    ('PLAN',       N'(OLD)',          N'PLAN',          900, 0, 0),
    ('AUDIT',      N'(OLD)',          N'AUDIT',         910, 0, 0)
) i (K, G, L, S, R, A);

INSERT INTO NPI.PrepHeadings (Milestone, ItemKey, GroupName, Label, SortNo, HasResult, HeadColor, IsActive, CreatedBy, UpdatedBy)
SELECT h.Milestone, h.ItemKey, h.GroupName, h.Label, h.SortNo, h.HasResult, CASE WHEN h.IsActive = 1 THEN '#FF0000' END, h.IsActive, N'script192', N'script192'
FROM @h h
WHERE NOT EXISTS (SELECT 1 FROM NPI.PrepHeadings x WHERE x.Milestone = h.Milestone AND x.ItemKey = h.ItemKey);
SET @heads = @@ROWCOUNT;
SET @off = (SELECT COUNT(*) FROM NPI.PrepHeadings WHERE IsActive = 0);

-- 2) Problems.IsDeleted -------------------------------------------------------
IF COL_LENGTH(N'NPI.Problems', N'IsDeleted') IS NULL
BEGIN
    ALTER TABLE NPI.Problems ADD IsDeleted BIT NOT NULL CONSTRAINT DF_Npi_Problems_Deleted DEFAULT 0;
    SET @col = 1;
END

-- 3) backfill PrepItems (insert only) -----------------------------------------
INSERT INTO NPI.PrepItems (NpiPartID, Milestone, ItemKey, SortNo, CreatedBy, UpdatedBy)
SELECT p.NpiPartID, h.Milestone, h.ItemKey, h.SortNo, N'script192', N'script192'
FROM NPI.Parts p CROSS JOIN NPI.PrepHeadings h
WHERE p.IsDeleted = 0 AND h.IsActive = 1
  AND NOT EXISTS (SELECT 1 FROM NPI.PrepItems i WHERE i.NpiPartID = p.NpiPartID AND i.Milestone = h.Milestone AND i.ItemKey = h.ItemKey);
SET @items = @@ROWCOUNT;

-- 4) global symbols = sister SPTT legend (only the untouched 191 seed rows) -----
IF OBJECT_ID(N'dbo.Bak_NPI_StatusSymbols_20261219', N'U') IS NULL
BEGIN
    SELECT * INTO dbo.Bak_NPI_StatusSymbols_20261219 FROM NPI.StatusSymbols;
    SET @bak = @@ROWCOUNT;
    IF @bak <> (SELECT COUNT(*) FROM NPI.StatusSymbols) THROW 50001, N'192: backup row count mismatch - rolled back', 1;
END
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_Npi_StatusSymbols_Shape' AND definition LIKE N'%PILL%')
BEGIN
    ALTER TABLE NPI.StatusSymbols DROP CONSTRAINT CK_Npi_StatusSymbols_Shape;
    ALTER TABLE NPI.StatusSymbols ADD CONSTRAINT CK_Npi_StatusSymbols_Shape CHECK (Shape IN ('CIRCLE','TRIANGLE','SQUARE','DIAMOND','CROSS','PILL'));
END
UPDATE s SET Shape = v.Shape, Color = v.Color, UpdatedBy = N'script192', UpdatedAt = GETDATE()
FROM NPI.StatusSymbols s
JOIN (VALUES ('NOT_STARTED', 'PILL',     '#D9D9D9'),
             ('ON_TIME',     'CIRCLE',   '#92D050'),
             ('AT_RISK',     'TRIANGLE', '#FFFF00'),
             ('DELAY',       'CIRCLE',   '#FF0000'),
             ('COMPLETED',   'CIRCLE',   '#92D050')) v (Code, Shape, Color) ON v.Code = s.Code
WHERE s.UpdatedBy = N'script191';
SET @sym = @@ROWCOUNT;

SELECT @heads AS headings_added, (SELECT COUNT(*) FROM NPI.PrepHeadings) AS headings_total, @off AS headings_inactive,
       @col AS problems_isdeleted_added, @items AS prepitems_added, @bak AS symbols_backed_up, @sym AS symbols_updated;
SELECT Milestone, COUNT(*) AS active_headings FROM NPI.PrepHeadings WHERE IsActive = 1 GROUP BY Milestone ORDER BY MIN(HeadingID);
SELECT Code, Shape, Color, UpdatedBy FROM NPI.StatusSymbols ORDER BY SortNo;
IF @Commit = 1 BEGIN COMMIT; PRINT N'192 COMMITTED: NPI prep headings ready'; END
ELSE BEGIN ROLLBACK; PRINT N'192 DRY-RUN - rolled back (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
