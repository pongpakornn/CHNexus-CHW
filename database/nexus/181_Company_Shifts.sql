-- ============================================================================
-- 181_Company_Shifts.sql : MASTER DATA > COMPANY WORKDAYS - เวลากะ DAY / NIGHT (CHR-Nexus only)
--   นนท์ ขอ: OEE DASHBOARD ต้องดูและกรองตามกะได้ โดยตั้งเวลากะเองที่ COMPANY WORKDAYS (DAY 08:00-20:00, NIGHT 20:00-08:00)
--   เปลี่ยนอะไร: สร้างตาราง Master.CompanyShifts (1 แถว = 1 กะ) และใส่ 2 แถวเริ่มต้น DAY / NIGHT เฉพาะแถวที่ยังไม่มี
--     add-only ไม่แก้แถวเดิม (เวลาที่ตั้งไว้แล้วบนหน้าจอไม่ถูกทับ) · ไม่กระทบ OEE LIVE และข้อมูลจาก FiSMaC (ยังเป็น 08 / 20 ตามเครื่องต้นทาง)
--     API ตรวจให้: เวลาเป็นชั่วโมงเต็ม, เริ่มไม่เท่ากับสิ้นสุด, สองกะไม่ทับกัน (เว้นช่วงว่างได้) · EndTime < StartTime = ข้ามเที่ยงคืน
--   วิธีใช้ซ้ำ: รันกับ CHR-Nexus ได้ทุกเครื่อง (.56 และ local) รันซ้ำได้ · อยากได้เวลาเริ่มต้นอื่นให้แก้ VALUES ก่อนรันครั้งแรก
--            @Commit = 0 -> dry-run (สร้างแล้ว ROLLBACK) · ตั้ง @Commit = 1 แล้วรันอีกครั้ง = สร้างจริง
--   Rollback: 181_Company_Shifts_rollback.sql (ลบตาราง เวลากะที่ตั้งไว้หาย OEE DASHBOARD กลับไปใช้ 08-20 / 20-08)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF UPPER(DB_NAME()) NOT LIKE N'CHR-NEXUS%' OR SCHEMA_ID(N'Master') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database after script 24 - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
DECLARE @existed BIT = CASE WHEN OBJECT_ID(N'Master.CompanyShifts', N'U') IS NULL THEN 0 ELSE 1 END, @added INT;
BEGIN TRAN;
IF @existed = 0
    CREATE TABLE Master.CompanyShifts
    (
        ShiftCode   NVARCHAR(10)  NOT NULL CONSTRAINT PK_CompanyShifts PRIMARY KEY
                    CONSTRAINT CK_CompanyShifts_Code CHECK (ShiftCode IN (N'DAY', N'NIGHT')),
        ShiftName   NVARCHAR(50)  NOT NULL,
        StartTime   TIME(0)       NOT NULL,
        EndTime     TIME(0)       NOT NULL,        -- EndTime < StartTime = crosses midnight
        CreatedBy   NVARCHAR(50)  NULL,
        CreatedDate DATETIME      NOT NULL CONSTRAINT DF_CompanyShifts_Created DEFAULT (GETDATE()),
        UpdatedBy   NVARCHAR(50)  NULL,
        UpdatedDate DATETIME      NOT NULL CONSTRAINT DF_CompanyShifts_Updated DEFAULT (GETDATE()),
        CONSTRAINT CK_CompanyShifts_Time CHECK (StartTime <> EndTime)
    );
INSERT INTO Master.CompanyShifts (ShiftCode, ShiftName, StartTime, EndTime)
SELECT v.Code, v.Name, v.S, v.E
FROM (VALUES (N'DAY', N'กะเช้า', '08:00', '20:00'), (N'NIGHT', N'กะดึก', '20:00', '08:00')) v (Code, Name, S, E)
WHERE NOT EXISTS (SELECT 1 FROM Master.CompanyShifts s WHERE s.ShiftCode = v.Code);
SET @added = @@ROWCOUNT;
SELECT @existed AS table_existed_before, @added AS shifts_added, (SELECT COUNT(*) FROM Master.CompanyShifts) AS shifts_total;
SELECT ShiftCode, ShiftName, StartTime, EndTime FROM Master.CompanyShifts ORDER BY ShiftCode;
IF @Commit = 1 BEGIN COMMIT; PRINT N'181 COMMITTED: Master.CompanyShifts ready'; END
ELSE BEGIN ROLLBACK; PRINT N'181 DRY-RUN - rolled back (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
