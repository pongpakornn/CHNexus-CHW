/* Rollback of 143: soft-delete the 4 imported charts (same as DELETE in the app; history kept). CHR-Nexus only. */
SET NOCOUNT ON;
IF DB_NAME() <> N'CHR-Nexus' THROW 50000, N'Run this script on CHR-Nexus only', 1;
UPDATE Mifc.Charts SET IsDeleted = 1, UpdatedAt = GETDATE() WHERE CreatedBy = N'XLS1207' AND Code IN (N'MIFC-2026-0001', N'MIFC-2026-0002', N'MIFC-2026-0003', N'MIFC-2026-0004') AND IsDeleted = 0;
PRINT N'MIFC charts removed: ' + CAST(@@ROWCOUNT AS NVARCHAR(10));
GO
