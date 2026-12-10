-- rollback 157: drops Pallet.PalletMoves and the added Pallet.Pallets columns (scan history + NEXUS-origin flags are lost).
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'Pallet.PalletMoves', N'U') IS NOT NULL DROP TABLE Pallet.PalletMoves;
IF OBJECT_ID(N'Pallet.Pallets', N'U') IS NOT NULL
BEGIN
    IF OBJECT_ID(N'DF_Pallet_Pallets_Origin', N'D') IS NOT NULL ALTER TABLE Pallet.Pallets DROP CONSTRAINT DF_Pallet_Pallets_Origin;
    IF COL_LENGTH(N'Pallet.Pallets', N'Origin') IS NOT NULL ALTER TABLE Pallet.Pallets DROP COLUMN Origin;
    IF COL_LENGTH(N'Pallet.Pallets', N'CreatedAt') IS NOT NULL ALTER TABLE Pallet.Pallets DROP COLUMN CreatedAt;
    IF COL_LENGTH(N'Pallet.Pallets', N'CreatedBy') IS NOT NULL ALTER TABLE Pallet.Pallets DROP COLUMN CreatedBy;
    IF COL_LENGTH(N'Pallet.Pallets', N'LocalUpdatedAt') IS NOT NULL ALTER TABLE Pallet.Pallets DROP COLUMN LocalUpdatedAt;
    IF COL_LENGTH(N'Pallet.Pallets', N'LocalUpdatedBy') IS NOT NULL ALTER TABLE Pallet.Pallets DROP COLUMN LocalUpdatedBy;
END
GO
SET NOEXEC OFF;
