-- ============================================================================
-- 193_Npi_Response_Pool_rollback.sql : ย้อน script 193 (CHR-Nexus only)
--   ลบ NPI.ResponsePool (ค่าที่ตั้งไว้ที่ SETUP › RESPONSE POOL หาย -> กลับไปใช้หัวหน้า / ผู้จัดการทุกฝ่าย) · รันซ้ำได้ · @Commit = 0 -> dry-run
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF UPPER(DB_NAME()) NOT LIKE N'CHR-NEXUS%' OR OBJECT_ID(N'NPI.ResponsePool', N'U') IS NULL
BEGIN PRINT N'193 rollback: nothing to do'; SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
BEGIN TRAN;
DROP TABLE IF EXISTS NPI.ResponsePool;
SELECT CASE WHEN OBJECT_ID(N'NPI.ResponsePool', N'U') IS NULL THEN 'dropped' ELSE 'still there' END AS response_pool;
IF @Commit = 1 BEGIN COMMIT; PRINT N'193 rolled back'; END
ELSE BEGIN ROLLBACK; PRINT N'193 rollback DRY-RUN - nothing was changed (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
