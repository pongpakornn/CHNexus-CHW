-- rollback 156: drops Pallet.Pallets (every registered pallet is lost; run the rollback of 157 first) and the Pallet schema if empty.
--   ฐานที่ติดตั้งด้วยชุดติดตั้ง CHW: ต้องลบแถวของสคริปต์ใน dbo.ChwInstallLog ด้วย
--   ไม่อย่างนั้นรัน 2-DATABASE ครั้งหน้าจะข้ามสคริปต์นี้ และตารางจะไม่ถูกสร้างใหม่ รันบรรทัดนี้เองหลัง rollback:
--     DELETE FROM dbo.ChwInstallLog WHERE Script = N'156_Pallet_Control.sql';
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF UPPER(DB_NAME()) NOT LIKE N'CHR-NEXUS%'
BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'Pallet.Pallets', N'U') IS NOT NULL DROP TABLE Pallet.Pallets;
IF SCHEMA_ID(N'Pallet') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sys.objects WHERE schema_id = SCHEMA_ID(N'Pallet')) EXEC (N'DROP SCHEMA Pallet');
GO
SET NOEXEC OFF;
GO
