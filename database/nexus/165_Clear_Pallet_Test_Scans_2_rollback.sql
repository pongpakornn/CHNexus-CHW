-- 165 rollback: put the test moves and the pallets' tested state back from the backup tables
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
BEGIN TRAN;
SET IDENTITY_INSERT Pallet.PalletMoves ON;
INSERT Pallet.PalletMoves (MoveID, PalletCode, Action, StatusBefore, StatusAfter, UserID, Computer, MovedAt)
SELECT b.MoveID, b.PalletCode, b.Action, b.StatusBefore, b.StatusAfter, b.UserID, b.Computer, b.MovedAt FROM Pallet.Bak_PalletMoves_165 b
WHERE NOT EXISTS (SELECT 1 FROM Pallet.PalletMoves m WHERE m.MoveID = b.MoveID);
SET IDENTITY_INSERT Pallet.PalletMoves OFF;
UPDATE p SET Status = b.Status, StatusText = b.StatusText, LocalUpdatedAt = b.LocalUpdatedAt, LocalUpdatedBy = b.LocalUpdatedBy
FROM Pallet.Pallets p JOIN Pallet.Bak_Pallets_165 b ON b.PalletCode = p.PalletCode;
COMMIT;
GO
