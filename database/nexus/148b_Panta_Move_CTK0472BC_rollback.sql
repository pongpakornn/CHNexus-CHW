-- ============================================================================
-- 148b_Panta_Move_CTK0472BC_rollback.sql : undo 148b (CHR-Nexus only)
--   coils still IN STORE-PANTA as moved by 148b -> back to the backed-up row (Nexus.Bak_Coils_20261208: stock, part, KG, LabelName)
--   + reverse CoilMoves 'MOVE' / CoilManageLog 'TRANSFER' rows (history kept) + recount both parts. A coil already used (OUT / cut) is left alone.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID('Nexus.Bak_Coils_20261208') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus with Nexus.Bak_Coils_20261208 - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @user VARCHAR(20) = '2124';
DECLARE @rows TABLE (CoilID INT PRIMARY KEY, NowStock INT, NowPart INT, NowKg DECIMAL(18, 3), BakStock INT, BakPart INT, BakKg DECIMAL(18, 3), CoilNo NVARCHAR(100));
BEGIN TRAN;
    INSERT INTO @rows
    SELECT c.CoilID, c.StockID, c.PartID, c.WeightKG, b.StockID, b.PartID, b.WeightKG, c.CoilNo
    FROM Nexus.Coils c WITH (UPDLOCK, HOLDLOCK) JOIN Nexus.Bak_Coils_20261208 b ON b.CoilID = c.CoilID
    WHERE c.CoilNo IN (N'CTK0472B', N'CTK0472C') AND c.StockID = 16 AND c.Status = 'IN';

    UPDATE c SET StockID = b.StockID, PartID = b.PartID, WeightKG = b.WeightKG, LabelName = b.LabelName, UpdatedDate = GETDATE()
    FROM Nexus.Coils c JOIN Nexus.Bak_Coils_20261208 b ON b.CoilID = c.CoilID WHERE c.CoilID IN (SELECT CoilID FROM @rows);
    SELECT Restored = @@ROWCOUNT;

    INSERT INTO Nexus.CoilMoves (CoilID, Action, FromStockID, FromPartID, FromStatus, FromWeightKG, ToStockID, ToPartID, ToStatus, WeightKG, UserID)
    SELECT CoilID, 'MOVE', NowStock, NowPart, 'IN', NowKg, BakStock, BakPart, 'IN', BakKg, @user FROM @rows;
    INSERT INTO Nexus.CoilManageLog (StockID, StockCode, PartID, PartCode, CoilID, CoilNo, MotherCoil, Action, Mode, WeightBefore, WeightAfter, Detail, Reason, UserID)
    SELECT BakStock, 'STORE-MAT', BakPart, 'CC07-2300-0012', CoilID, CoilNo, NULL, 'TRANSFER', NULL, NowKg, BakKg, N'rollback 148b: back to STORE-MAT', N'148b rollback', @user FROM @rows;

    DECLARE @p TABLE (StockID INT, PartID INT);
    INSERT INTO @p SELECT DISTINCT NowStock, NowPart FROM @rows UNION SELECT DISTINCT BakStock, BakPart FROM @rows;
    UPDATE p SET CoilQuantity = x.n, StockQuantity = x.kg FROM Nexus.Parts p JOIN @p k ON k.PartID = p.PartID AND k.StockID = 1
    CROSS APPLY (SELECT COUNT(CASE WHEN Status = 'IN' THEN 1 END) n, ISNULL(SUM(CASE WHEN Status = 'IN' THEN WeightKG END), 0) kg FROM Nexus.Coils WHERE StockID = 1 AND PartID = p.PartID) x;
    UPDATE s SET BoxQuantity = x.n, Quantity = x.kg FROM Nexus.PartStocks s JOIN @p k ON k.PartID = s.PartID AND k.StockID = s.StockID AND k.StockID <> 1
    CROSS APPLY (SELECT COUNT(CASE WHEN Status = 'IN' THEN 1 END) n, ISNULL(SUM(CASE WHEN Status = 'IN' THEN WeightKG END), 0) kg FROM Nexus.Coils WHERE StockID = s.StockID AND PartID = s.PartID) x;
COMMIT;
GO
SET NOEXEC OFF;
GO
