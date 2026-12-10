-- rollback 78: customer names back to the values saved in Master.Customers_Bak78,
--   customers added by script 78 removed (only those no part uses), CustomerNameThai + backup table dropped
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
BEGIN TRAN;
IF OBJECT_ID(N'Master.Customers_Bak78', N'U') IS NOT NULL
    UPDATE c SET CustomerName = b.CustomerName FROM Master.Customers c JOIN Master.Customers_Bak78 b ON b.CustomerID = c.CustomerID;
DELETE c FROM Master.Customers c
WHERE c.CreatedBy = N'SCRIPT78'
  AND NOT EXISTS (SELECT 1 FROM Nexus.Parts p WHERE UPPER(LTRIM(RTRIM(p.Customer))) = UPPER(LTRIM(RTRIM(c.CustomerCode))));
PRINT CONCAT(N'customers removed: ', @@ROWCOUNT);
COMMIT;
GO
IF COL_LENGTH(N'Master.Customers', N'CustomerNameThai') IS NOT NULL ALTER TABLE Master.Customers DROP COLUMN CustomerNameThai;
IF OBJECT_ID(N'Master.Customers_Bak78', N'U') IS NOT NULL DROP TABLE Master.Customers_Bak78;
GO
SET NOEXEC OFF;
