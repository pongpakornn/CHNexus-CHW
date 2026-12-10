-- rollback 156: drops Pallet.Pallets (the synced copy; the PalletDB source is untouched) and the Pallet schema if empty.
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'Pallet.Pallets', N'U') IS NOT NULL DROP TABLE Pallet.Pallets;
IF SCHEMA_ID(N'Pallet') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sys.objects WHERE schema_id = SCHEMA_ID(N'Pallet')) EXEC (N'DROP SCHEMA Pallet');
GO
SET NOEXEC OFF;
