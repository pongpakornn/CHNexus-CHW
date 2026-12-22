-- ============================================================================
-- 199_NPI_Clear_Test_Projects.sql : NPI - ล้างโปรเจกต์ทดสอบออกทั้งหมด (CHR-Nexus only)
--   นนท์ ขอ (2026-12-21): ก่อนแคปหน้าจอทำคู่มือ NPI ให้ล้างข้อมูลเทสออกให้หมด
--   เปลี่ยนอะไร: ลบโปรเจกต์ใน @Projects และทุกอย่างที่ผูกกับโปรเจกต์นั้น
--     Files, Problems, TaskHistory, AccuracyChecks, PrepItems, Tasks, Parts, ProjectMembers, Projects
--     ไม่แตะค่า SETUP: TaskTemplates, PrepHeadings, ResponsePool, StatusSymbols
--   สำรองก่อนลบ: dbo.Bak_NPI_<Table>_20261221 (เฉพาะแถวที่ลบ) · ลบ Bak_ ได้เมื่อนนท์ยืนยันว่าไม่ต้องใช้แล้ว
--   วิธีใช้ซ้ำ: แก้ @Projects (ProjectID คั่นด้วย ,) และวันที่ใน Bak_ แล้วรัน
--     @Commit = 0 -> dry-run (แสดงจำนวนแล้ว ROLLBACK) · @Commit = 1 -> ลบจริง
--   Rollback: 199_NPI_Clear_Test_Projects_rollback.sql (ใส่กลับจาก Bak_ ด้วย ID เดิม)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF UPPER(DB_NAME()) <> N'CHR-NEXUS' OR OBJECT_ID(N'NPI.Projects', N'U') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus (NPI.Projects must exist) - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
DECLARE @Projects NVARCHAR(400) = N'1,2';
IF OBJECT_ID(N'dbo.Bak_NPI_Projects_20261221', N'U') IS NOT NULL
BEGIN RAISERROR(N'Bak_NPI_*_20261221 already exist - already run today? nothing was changed', 16, 1); RETURN; END

BEGIN TRAN;
SELECT ProjectID INTO #p FROM NPI.Projects WHERE ProjectID IN (SELECT TRY_CAST(value AS INT) FROM STRING_SPLIT(@Projects, N','));
SELECT NpiPartID INTO #pt FROM NPI.Parts WHERE ProjectID IN (SELECT ProjectID FROM #p);
SELECT TaskID INTO #t FROM NPI.Tasks WHERE ProjectID IN (SELECT ProjectID FROM #p);
SELECT ProblemID INTO #pr FROM NPI.Problems WHERE ProjectID IN (SELECT ProjectID FROM #p) OR NpiPartID IN (SELECT NpiPartID FROM #pt) OR TaskID IN (SELECT TaskID FROM #t);

SELECT * INTO dbo.Bak_NPI_Files_20261221 FROM NPI.Files WHERE ProjectID IN (SELECT ProjectID FROM #p) OR NpiPartID IN (SELECT NpiPartID FROM #pt) OR TaskID IN (SELECT TaskID FROM #t) OR ProblemID IN (SELECT ProblemID FROM #pr);
SELECT * INTO dbo.Bak_NPI_Problems_20261221 FROM NPI.Problems WHERE ProblemID IN (SELECT ProblemID FROM #pr);
SELECT * INTO dbo.Bak_NPI_TaskHistory_20261221 FROM NPI.TaskHistory WHERE TaskID IN (SELECT TaskID FROM #t);
SELECT * INTO dbo.Bak_NPI_AccuracyChecks_20261221 FROM NPI.AccuracyChecks WHERE NpiPartID IN (SELECT NpiPartID FROM #pt);
SELECT * INTO dbo.Bak_NPI_PrepItems_20261221 FROM NPI.PrepItems WHERE NpiPartID IN (SELECT NpiPartID FROM #pt);
SELECT * INTO dbo.Bak_NPI_Tasks_20261221 FROM NPI.Tasks WHERE TaskID IN (SELECT TaskID FROM #t);
SELECT * INTO dbo.Bak_NPI_Parts_20261221 FROM NPI.Parts WHERE NpiPartID IN (SELECT NpiPartID FROM #pt);
SELECT * INTO dbo.Bak_NPI_ProjectMembers_20261221 FROM NPI.ProjectMembers WHERE ProjectID IN (SELECT ProjectID FROM #p);
SELECT * INTO dbo.Bak_NPI_Projects_20261221 FROM NPI.Projects WHERE ProjectID IN (SELECT ProjectID FROM #p);

DELETE FROM NPI.Files WHERE FileID IN (SELECT FileID FROM dbo.Bak_NPI_Files_20261221);
DELETE FROM NPI.Problems WHERE ProblemID IN (SELECT ProblemID FROM #pr);
DELETE FROM NPI.TaskHistory WHERE TaskID IN (SELECT TaskID FROM #t);
DELETE FROM NPI.AccuracyChecks WHERE NpiPartID IN (SELECT NpiPartID FROM #pt);
DELETE FROM NPI.PrepItems WHERE NpiPartID IN (SELECT NpiPartID FROM #pt);
DELETE FROM NPI.Tasks WHERE TaskID IN (SELECT TaskID FROM #t);
DELETE FROM NPI.Parts WHERE NpiPartID IN (SELECT NpiPartID FROM #pt);
DELETE FROM NPI.ProjectMembers WHERE ProjectID IN (SELECT ProjectID FROM #p);
DELETE FROM NPI.Projects WHERE ProjectID IN (SELECT ProjectID FROM #p);

SELECT (SELECT COUNT(*) FROM dbo.Bak_NPI_Projects_20261221) AS Projects, (SELECT COUNT(*) FROM dbo.Bak_NPI_Tasks_20261221) AS Tasks,
       (SELECT COUNT(*) FROM dbo.Bak_NPI_Parts_20261221) AS Parts, (SELECT COUNT(*) FROM dbo.Bak_NPI_PrepItems_20261221) AS PrepItems,
       (SELECT COUNT(*) FROM dbo.Bak_NPI_AccuracyChecks_20261221) AS Checks, (SELECT COUNT(*) FROM dbo.Bak_NPI_ProjectMembers_20261221) AS Members,
       (SELECT COUNT(*) FROM dbo.Bak_NPI_Files_20261221) AS Files, (SELECT COUNT(*) FROM dbo.Bak_NPI_Problems_20261221) AS Problems,
       (SELECT COUNT(*) FROM dbo.Bak_NPI_TaskHistory_20261221) AS History, (SELECT COUNT(*) FROM NPI.Projects) AS ProjectsLeft;
IF @Commit = 1 BEGIN COMMIT; PRINT N'199 applied'; END
ELSE BEGIN ROLLBACK; PRINT N'199 DRY-RUN - nothing was changed (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
