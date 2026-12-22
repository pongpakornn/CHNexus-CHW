-- ============================================================================
-- 156_Pallet_Control.sql : PALLET CONTROL (returnable pallets)  (CHR-Nexus only, add-only)
--   Pallet.Pallets = one row per pallet: added by hand, by Excel import, or copied by SYNC from an optional PalletDB (read-only source).
--   Status codes: IN / OUT / REPAIR / OTHER (StatusText keeps the source text). CustomerCode = Master.Customers.CustomerCode when matched.
--   Permission SystemID PalletControl is code-registered (no rows added to Nexus.Permissions). Safe to re-run.
-- Rollback: 156_Pallet_Control_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON;
GO
IF UPPER(DB_NAME()) NOT LIKE N'CHR-NEXUS%'
BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF SCHEMA_ID(N'Pallet') IS NULL EXEC (N'CREATE SCHEMA Pallet');
GO
IF OBJECT_ID(N'Pallet.Pallets', N'U') IS NULL
CREATE TABLE Pallet.Pallets (
    PalletCode      NVARCHAR(100)  NOT NULL CONSTRAINT PK_Pallet_Pallets PRIMARY KEY,
    PalletType      NVARCHAR(100)  NULL,
    CustomerShort   NVARCHAR(100)  NULL,
    CustomerCode    NVARCHAR(50)   NULL,
    Status          VARCHAR(10)    NOT NULL CONSTRAINT DF_Pallet_Pallets_Status DEFAULT 'OTHER',
    StatusText      NVARCHAR(200)  NULL,
    SourceUpdatedAt DATETIME2      NULL,
    SyncedAt        DATETIME2      NOT NULL CONSTRAINT DF_Pallet_Pallets_Synced DEFAULT SYSDATETIME(),
    CONSTRAINT CK_Pallet_Pallets_Status CHECK (Status IN ('IN','OUT','REPAIR','OTHER'))
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Pallet_Pallets_Customer' AND object_id = OBJECT_ID(N'Pallet.Pallets'))
    CREATE INDEX IX_Pallet_Pallets_Customer ON Pallet.Pallets (CustomerShort) INCLUDE (PalletType, Status);
GO
DECLARE @n INT = (SELECT COUNT(*) FROM Pallet.Pallets);
PRINT N'Pallet.Pallets rows: ' + CAST(@n AS NVARCHAR(20));
GO
SET NOEXEC OFF;
GO
