-- ============================================================================
-- 157_Pallet_Master_Scan.sql : PALLET CONTROL master + scan (CHR-Nexus only, add-only)
--   Pallet.Pallets + Origin (PALLETDB = copied by SYNC, the column default | NEXUS = added here by hand / import, set by the API), CreatedAt/By, LocalUpdatedAt/By (set by scan in CHR-Nexus; sync never overwrites newer local edits)
--   Pallet.PalletMoves = log of every register / IN / OUT / REPAIR. Safe to re-run.
-- Rollback: 157_Pallet_Master_Scan_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON;
GO
IF UPPER(DB_NAME()) NOT LIKE N'CHR-NEXUS%'
BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'Pallet.Pallets', N'U') IS NULL BEGIN RAISERROR(N'Run 156_Pallet_Control.sql first', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'Pallet.Pallets', N'Origin') IS NULL ALTER TABLE Pallet.Pallets ADD Origin VARCHAR(10) NOT NULL CONSTRAINT DF_Pallet_Pallets_Origin DEFAULT 'PALLETDB';
IF COL_LENGTH(N'Pallet.Pallets', N'CreatedAt') IS NULL ALTER TABLE Pallet.Pallets ADD CreatedAt DATETIME2 NULL;
IF COL_LENGTH(N'Pallet.Pallets', N'CreatedBy') IS NULL ALTER TABLE Pallet.Pallets ADD CreatedBy NVARCHAR(50) NULL;
IF COL_LENGTH(N'Pallet.Pallets', N'LocalUpdatedAt') IS NULL ALTER TABLE Pallet.Pallets ADD LocalUpdatedAt DATETIME2 NULL;
IF COL_LENGTH(N'Pallet.Pallets', N'LocalUpdatedBy') IS NULL ALTER TABLE Pallet.Pallets ADD LocalUpdatedBy NVARCHAR(50) NULL;
GO
IF OBJECT_ID(N'Pallet.PalletMoves', N'U') IS NULL
CREATE TABLE Pallet.PalletMoves (
    MoveID       BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Pallet_PalletMoves PRIMARY KEY,
    PalletCode   NVARCHAR(100) NOT NULL,
    Action       VARCHAR(10)   NOT NULL,
    StatusBefore VARCHAR(10)   NULL,
    StatusAfter  VARCHAR(10)   NOT NULL,
    UserID       NVARCHAR(50)  NULL,
    MovedAt      DATETIME2     NOT NULL CONSTRAINT DF_Pallet_PalletMoves_At DEFAULT SYSDATETIME(),
    Computer     NVARCHAR(100) NULL,
    CONSTRAINT CK_Pallet_PalletMoves_Action CHECK (Action IN ('IN','OUT','REPAIR','REGISTER'))
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Pallet_PalletMoves_MovedAt' AND object_id = OBJECT_ID(N'Pallet.PalletMoves'))
    CREATE INDEX IX_Pallet_PalletMoves_MovedAt ON Pallet.PalletMoves (MovedAt);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Pallet_PalletMoves_Code' AND object_id = OBJECT_ID(N'Pallet.PalletMoves'))
    CREATE INDEX IX_Pallet_PalletMoves_Code ON Pallet.PalletMoves (PalletCode);
GO
DECLARE @n INT = (SELECT COUNT(*) FROM Pallet.PalletMoves);
PRINT N'Pallet.PalletMoves rows: ' + CAST(@n AS NVARCHAR(20));
GO
SET NOEXEC OFF;
GO
