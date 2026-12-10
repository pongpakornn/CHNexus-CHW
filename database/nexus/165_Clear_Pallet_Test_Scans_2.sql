-- ============================================================================
-- 165_Clear_Pallet_Test_Scans_2.sql : remove นนท์'s PALLET scan tests of 2026-12-11 (CHR-Nexus only)
--   Pallet.PalletMoves MoveID 20-103 (42 pallets 4P00 / DENSO, OUT then IN, UserID 2124) -> backup Pallet.Bak_PalletMoves_165 then delete.
--   Those 4 pallets go back to their pre-test state: Status IN (StatusBefore of their first move), StatusText of IN,
--   LocalUpdatedAt / LocalUpdatedBy NULL (old values kept in Pallet.Bak_Pallets_165). @Commit = 0 -> dry-run.
-- Rollback: 165_Clear_Pallet_Test_Scans_2_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
BEGIN TRAN;
IF OBJECT_ID('Pallet.Bak_PalletMoves_165') IS NULL
    SELECT * INTO Pallet.Bak_PalletMoves_165 FROM Pallet.PalletMoves WHERE MoveID BETWEEN 20 AND 103 AND MovedAt < '2026-12-12';
IF OBJECT_ID('Pallet.Bak_Pallets_165') IS NULL
    SELECT * INTO Pallet.Bak_Pallets_165 FROM Pallet.Pallets WHERE PalletCode IN (SELECT DISTINCT PalletCode FROM Pallet.Bak_PalletMoves_165);
DECLARE @inText NVARCHAR(200) = (SELECT TOP 1 StatusText FROM Pallet.Pallets WHERE Status = 'IN' AND LocalUpdatedAt IS NULL GROUP BY StatusText ORDER BY COUNT(*) DESC);
;WITH first AS (SELECT PalletCode, StatusBefore, ROW_NUMBER() OVER (PARTITION BY PalletCode ORDER BY MoveID) rn FROM Pallet.Bak_PalletMoves_165)
UPDATE p SET Status = f.StatusBefore, StatusText = CASE WHEN f.StatusBefore = 'IN' THEN @inText ELSE p.StatusText END, LocalUpdatedAt = NULL, LocalUpdatedBy = NULL
FROM Pallet.Pallets p JOIN first f ON f.PalletCode = p.PalletCode AND f.rn = 1
WHERE p.LocalUpdatedAt IS NOT NULL AND NOT EXISTS (SELECT 1 FROM Pallet.PalletMoves m WHERE m.PalletCode = p.PalletCode AND m.MoveID > 103);
PRINT CONCAT('pallets restored: ', @@ROWCOUNT);
DELETE m FROM Pallet.PalletMoves m JOIN Pallet.Bak_PalletMoves_165 b ON b.MoveID = m.MoveID;
PRINT CONCAT('moves deleted: ', @@ROWCOUNT);
SELECT (SELECT COUNT(*) FROM Pallet.PalletMoves) AS moves_left, (SELECT COUNT(*) FROM Pallet.Pallets WHERE LocalUpdatedAt IS NOT NULL) AS local_edited;
SELECT PalletCode, Status, LocalUpdatedAt FROM Pallet.Pallets WHERE PalletCode IN (SELECT PalletCode FROM Pallet.Bak_Pallets_165);
IF @Commit = 1 BEGIN COMMIT; PRINT 'COMMITTED'; END ELSE BEGIN ROLLBACK; PRINT 'DRY-RUN - rolled back'; END
GO
