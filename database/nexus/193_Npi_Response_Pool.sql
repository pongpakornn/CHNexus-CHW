-- ============================================================================
-- 193_Npi_Response_Pool.sql : NPI - กลุ่มผู้ที่เลือกเป็น RESPONSE (ผู้รับผิดชอบ / หัวหน้าที่รับเซ็นต์) ได้ (CHR-Nexus only)
--   นนท์ ขอ: ตั้งค่าได้ว่า ฝ่าย / แผนก / หน่วย ไหน และตำแหน่งใด เลือกเป็น RESPONSE ได้ ตัวเลือกจะกรองเฉพาะคนกลุ่มนี้
--     เริ่มต้น = ทุกฝ่ายวิศวกรรม + ตำแหน่งตั้งแต่ผู้จัดการจนถึงหัวหน้า
--   เปลี่ยนอะไร: สร้าง NPI.ResponsePool (Kind = DIVISION / SECTION / UNIT / POSITION, Value, IsActive) และใส่ค่าเริ่มต้นจาก Nexus.Users
--     (ใส่เฉพาะเมื่อตารางยังว่าง · ฝ่าย = ค่า Division ที่มี "วิศวกรรม" · ตำแหน่ง = ที่มี "หัวหน้า" / "ผู้จัดการ")
--     ไม่แก้ / ไม่ลบข้อมูลเดิม · งานที่มี RESPONSE เดิมอยู่แล้วใช้ต่อได้ (ตรวจเฉพาะตอนเปลี่ยนค่า)
--   วิธีใช้ซ้ำ: รันกับ CHR-Nexus ได้ทุกเครื่อง (.56 และ local) รันซ้ำได้ · แก้ค่าที่ NPI › SETUP › RESPONSE POOL
--     @Commit = 0 -> dry-run (ทำแล้ว ROLLBACK แสดงจำนวน) · ตั้ง @Commit = 1 แล้วรันอีกครั้ง = ทำจริง
--   Rollback: 193_Npi_Response_Pool_rollback.sql (ลบตาราง -> กลับไปใช้กฎเดิม = หัวหน้า / ผู้จัดการทุกฝ่าย)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF UPPER(DB_NAME()) NOT LIKE N'CHR-NEXUS%' OR OBJECT_ID(N'NPI.Tasks', N'U') IS NULL OR OBJECT_ID(N'Nexus.Users', N'U') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database after 190 - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
DECLARE @div INT = 0, @pos INT = 0;
BEGIN TRAN;

IF OBJECT_ID(N'NPI.ResponsePool', N'U') IS NULL
CREATE TABLE NPI.ResponsePool (
    PoolID    INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Npi_ResponsePool PRIMARY KEY,
    Kind      VARCHAR(10)   NOT NULL CONSTRAINT CK_Npi_ResponsePool_Kind CHECK (Kind IN ('DIVISION','SECTION','UNIT','POSITION')),
    Value     NVARCHAR(100) NOT NULL,
    IsActive  BIT           NOT NULL CONSTRAINT DF_Npi_ResponsePool_Active DEFAULT 1,
    CreatedBy NVARCHAR(50)  NULL,
    CreatedAt DATETIME      NOT NULL CONSTRAINT DF_Npi_ResponsePool_Created DEFAULT GETDATE(),
    UpdatedBy NVARCHAR(50)  NULL,
    UpdatedAt DATETIME      NOT NULL CONSTRAINT DF_Npi_ResponsePool_Updated DEFAULT GETDATE(),
    CONSTRAINT UX_Npi_ResponsePool UNIQUE (Kind, Value)
);

-- seed only when empty (dynamic SQL: the table may be created in this same batch)
IF NOT EXISTS (SELECT 1 FROM NPI.ResponsePool)
BEGIN
    EXEC sp_executesql N'
    INSERT NPI.ResponsePool (Kind, Value, CreatedBy, UpdatedBy)
    SELECT DISTINCT ''DIVISION'', LTRIM(RTRIM(Division)), N''script193'', N''script193'' FROM Nexus.Users
    WHERE ISNULL(IsLocked, 0) = 0 AND ISNULL(Department, N'''') <> N''STATION'' AND LTRIM(RTRIM(ISNULL(Division, N''''))) <> N''''
      AND REPLACE(REPLACE(Division, N''เเ'', N''แ''), N'' '', N'''') LIKE N''%วิศวกรรม%'';
    SET @n = @@ROWCOUNT;', N'@n INT OUTPUT', @div OUTPUT;
    EXEC sp_executesql N'
    INSERT NPI.ResponsePool (Kind, Value, CreatedBy, UpdatedBy)
    SELECT DISTINCT ''POSITION'', LTRIM(RTRIM(Position)), N''script193'', N''script193'' FROM Nexus.Users
    WHERE ISNULL(IsLocked, 0) = 0 AND ISNULL(Department, N'''') <> N''STATION'' AND LTRIM(RTRIM(ISNULL(Position, N''''))) <> N''''
      AND (REPLACE(REPLACE(Position, N''เเ'', N''แ''), N'' '', N'''') LIKE N''%หัวหน้า%'' OR REPLACE(REPLACE(Position, N''เเ'', N''แ''), N'' '', N'''') LIKE N''%ผู้จัดการ%'');
    SET @n = @@ROWCOUNT;', N'@n INT OUTPUT', @pos OUTPUT;
END
PRINT CONCAT(N'seeded DIVISION=', @div, N' POSITION=', @pos);
SELECT Kind, Value, IsActive FROM NPI.ResponsePool ORDER BY Kind, Value;
IF @Commit = 1 BEGIN COMMIT; PRINT N'193 applied'; END
ELSE BEGIN ROLLBACK; PRINT N'193 DRY-RUN - nothing was changed (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
