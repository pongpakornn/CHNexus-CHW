/* CHR-Nexus 126 rollback: put the cleared COAT / ZINC scans back from Nexus.ScanTransactions_Bak126 (same TransactionID).
   Inserts fire the INSERT triggers again (Rolling3Months only removes rows older than 3 months; AutoPR checks MIN) - run only on CHR-Nexus. */
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET XACT_ABORT ON;
SET NOCOUNT ON;
IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID(N'Nexus.ScanTransactions_Bak126') IS NULL
BEGIN
    RAISERROR(N'Run on CHR-Nexus after script 126 only.', 16, 1);
    RETURN;
END;
BEGIN TRAN;
DECLARE @cols NVARCHAR(MAX), @sql NVARCHAR(MAX);
SELECT @cols = STRING_AGG(QUOTENAME(name), N', ') WITHIN GROUP (ORDER BY column_id)
FROM sys.columns WHERE object_id = OBJECT_ID(N'Nexus.ScanTransactions') AND is_computed = 0;
SET @sql = N'SET IDENTITY_INSERT Nexus.ScanTransactions ON; INSERT INTO Nexus.ScanTransactions (' + @cols + N') SELECT ' + @cols
         + N' FROM Nexus.ScanTransactions_Bak126 b WHERE NOT EXISTS (SELECT 1 FROM Nexus.ScanTransactions t WHERE t.TransactionID = b.TransactionID);'
         + N' PRINT CAST(@@ROWCOUNT AS NVARCHAR(20)) + N'' scans restored''; SET IDENTITY_INSERT Nexus.ScanTransactions OFF;';
EXEC sp_executesql @sql;
COMMIT;
PRINT N'126 rollback done (backup table kept)';
