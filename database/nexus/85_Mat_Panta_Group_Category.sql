-- 85: STORE-MAT / STORE-PANTA Store table grouped by CATEGORY (4C / 4L) instead of MATERIAL (steel grade, e.g. SPCC-SD)
--   นนท์ 2026-11-28: "ตัวพวก SPCC ... Store-Mat เป็น 4C และ Panta เป็น 4L ไปก่อน Type เหมือนเดิม" · steel type untouched
--   Same as STOCK SETTING > GROUP BY = CATEGORY. Rollback: 85_Mat_Panta_Group_Category_rollback.sql
SET NOCOUNT ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
UPDATE Nexus.Stocks SET GroupBy = 'CATEGORY', UpdatedBy = 'SCRIPT85', UpdatedDate = GETDATE()
WHERE StockCode IN ('STORE-MAT', 'STORE-PANTA') AND GroupBy = 'MATERIAL';
SELECT Changed = @@ROWCOUNT;
GO
SET NOEXEC OFF;
