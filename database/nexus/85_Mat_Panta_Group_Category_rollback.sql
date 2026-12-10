-- rollback 85: STORE-MAT / STORE-PANTA back to GROUP BY MATERIAL (steel grade)
SET NOCOUNT ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
UPDATE Nexus.Stocks SET GroupBy = 'MATERIAL', UpdatedBy = 'ROLLBACK85', UpdatedDate = GETDATE()
WHERE StockCode IN ('STORE-MAT', 'STORE-PANTA') AND GroupBy = 'CATEGORY';
SELECT Restored = @@ROWCOUNT;
GO
SET NOEXEC OFF;
