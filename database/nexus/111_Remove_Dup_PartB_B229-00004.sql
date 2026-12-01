-- ============================================================================
-- 111_Remove_Dup_PartB_B229-00004.sql : remove the duplicate STORE-SUB part with no image  (CHR-Nexus only)
--   นนท์ 2026-12-01: "เอาตัวที่ซ้ำที่ไม่มีรูปออกไปให้หน่อยครับ"
--   PART B B229-00004 existed twice: PartID 14919 (no image, hidden, qty 0, no max/min, never scanned)
--   and PartID 19558 (image STORE-SUB-19.jpg, shown, Max 16 / Min 6) which stays.
--   14919 has only its STORE-SUB PartStocks row; no scans, coils, field values, W/O, PR or Max-Min rows.
--   Backup: Nexus.Parts_Bak111 + Nexus.PartStocks_Bak111. Rollback: 111_..._rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus'
BEGIN RAISERROR(N'Run on CHR-Nexus - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF NOT EXISTS (SELECT 1 FROM Nexus.Parts WHERE PartID = 14919 AND PartB = N'B229-00004' AND ImageFileName IS NULL)
BEGIN SELECT Result = N'PartID 14919 already removed or changed - nothing changed'; SET NOEXEC ON; END
GO
IF EXISTS (SELECT 1 FROM Nexus.ScanTransactions WHERE PartID = 14919) OR EXISTS (SELECT 1 FROM Nexus.Coils WHERE PartID = 14919)
   OR EXISTS (SELECT 1 FROM Nexus.PartFieldValues WHERE PartID = 14919) OR EXISTS (SELECT 1 FROM Nexus.MaxMinPartConfigs WHERE PartID = 14919)
   OR EXISTS (SELECT 1 FROM PC.WoItems WHERE PartID = 14919)
   OR EXISTS (SELECT 1 FROM Nexus.PartStocks WHERE PartID = 14919 AND (StockID <> 28 OR Quantity <> 0))
BEGIN RAISERROR(N'PartID 14919 now has history / stock - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
BEGIN TRAN;
IF OBJECT_ID(N'Nexus.Parts_Bak111', N'U') IS NULL SELECT *, GETDATE() AS BackupDate INTO Nexus.Parts_Bak111 FROM Nexus.Parts WHERE PartID = 14919;
IF OBJECT_ID(N'Nexus.PartStocks_Bak111', N'U') IS NULL SELECT *, GETDATE() AS BackupDate INTO Nexus.PartStocks_Bak111 FROM Nexus.PartStocks WHERE PartID = 14919;
DELETE FROM Nexus.PartStocks WHERE PartID = 14919;
SELECT PartStocksDeleted = @@ROWCOUNT;
DELETE FROM Nexus.Parts WHERE PartID = 14919;
SELECT PartsDeleted = @@ROWCOUNT;
COMMIT;
SELECT PartID, PartCode, PartB, ImageFileName FROM Nexus.Parts WHERE PartB = N'B229-00004';
GO
SET NOEXEC OFF;
