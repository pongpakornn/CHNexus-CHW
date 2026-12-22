-- rollback 157: drops Pallet.PalletMoves and the added Pallet.Pallets columns (scan history + NEXUS-origin flags are lost).
--   ฐานที่ติดตั้งด้วยชุดติดตั้ง CHW: ต้องลบแถวของสคริปต์ใน dbo.ChwInstallLog ด้วย
--   ไม่อย่างนั้นรัน 2-DATABASE ครั้งหน้าจะข้ามสคริปต์นี้ และตารางจะไม่ถูกสร้างใหม่ รันบรรทัดนี้เองหลัง rollback:
--     DELETE FROM dbo.ChwInstallLog WHERE Script = N'157_Pallet_Master_Scan.sql';
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF UPPER(DB_NAME()) NOT LIKE N'CHR-NEXUS%'
BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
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
GO
