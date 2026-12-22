-- ============================================================================
-- 192_NPI_Prep_Headings_rollback.sql : ย้อน script 192 (CHR-Nexus only)
--   คืนสัญลักษณ์กลาง 5 แถวจาก dbo.Bak_NPI_StatusSymbols_20261219 + CHECK รูปทรงแบบเดิม (ไม่มี PILL)
--   ลบ NPI.PrepHeadingSymbols, NPI.PrepHeadings (สีต่อหัวข้อที่ตั้งไว้หาย) และ NPI.Problems.IsDeleted (ปัญหาที่ลบไว้จะกลับมาแสดง)
--   PrepItems ที่ 192 เติมไว้ไม่ลบ (อาจมีข้อมูลที่กรอกแล้ว) · Bak_ ไม่ลบ (ลบเองเมื่อแน่ใจ) · รันซ้ำได้ · @Commit = 0 -> dry-run
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF UPPER(DB_NAME()) NOT LIKE N'CHR-NEXUS%' OR SCHEMA_ID(N'NPI') IS NULL
BEGIN PRINT N'192 rollback: nothing to do'; SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0, @sym INT = 0;
BEGIN TRAN;
IF OBJECT_ID(N'dbo.Bak_NPI_StatusSymbols_20261219', N'U') IS NOT NULL
BEGIN
    UPDATE s SET Shape = b.Shape, Color = b.Color, UpdatedBy = b.UpdatedBy, UpdatedAt = b.UpdatedAt
    FROM NPI.StatusSymbols s JOIN dbo.Bak_NPI_StatusSymbols_20261219 b ON b.Code = s.Code;
    SET @sym = @@ROWCOUNT;
END;
IF EXISTS (SELECT 1 FROM NPI.StatusSymbols WHERE Shape = 'PILL')
    THROW 50002, N'192 rollback: a PILL symbol is still in use (no backup row) - rolled back', 1;
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_Npi_StatusSymbols_Shape' AND definition LIKE N'%PILL%')
BEGIN
    ALTER TABLE NPI.StatusSymbols DROP CONSTRAINT CK_Npi_StatusSymbols_Shape;
    ALTER TABLE NPI.StatusSymbols ADD CONSTRAINT CK_Npi_StatusSymbols_Shape CHECK (Shape IN ('CIRCLE','TRIANGLE','SQUARE','DIAMOND','CROSS'));
END
DROP TABLE IF EXISTS NPI.PrepHeadingSymbols;
DROP TABLE IF EXISTS NPI.PrepHeadings;
IF COL_LENGTH(N'NPI.Problems', N'IsDeleted') IS NOT NULL
BEGIN
    IF OBJECT_ID(N'NPI.DF_Npi_Problems_Deleted', N'D') IS NOT NULL ALTER TABLE NPI.Problems DROP CONSTRAINT DF_Npi_Problems_Deleted;
    EXEC (N'ALTER TABLE NPI.Problems DROP COLUMN IsDeleted');
END
SELECT @sym AS symbols_restored, CASE WHEN OBJECT_ID(N'NPI.PrepHeadings', N'U') IS NULL THEN 'dropped' ELSE 'still there' END AS headings,
       CASE WHEN COL_LENGTH(N'NPI.Problems', N'IsDeleted') IS NULL THEN 'dropped' ELSE 'still there' END AS problems_isdeleted;
IF @Commit = 1 BEGIN COMMIT; PRINT N'192 rolled back'; END
ELSE BEGIN ROLLBACK; PRINT N'192 rollback DRY-RUN - nothing was changed (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
