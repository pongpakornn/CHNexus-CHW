-- ============================================================================
-- 148b_Panta_Move_CTK0472BC.sql : AP1 (นนท์ approved 2026-12-08) - CHR-Nexus only, run after 148
--   Master coils CTK0472B / CTK0472C are still at Penta (PentaOnlineStock 08-12-2026 090000: MC 8,565 / 8,990 KG) but sit in
--   STORE-MAT (part CC07-2300-0012, 0 KG) -> slit labels of them were HELD (no master in STORE-PANTA).
--   Move both rows to STORE-PANTA, part CC07-2300-0011, Penta weight, LabelName = Penta spec + size.
--   Backup: Nexus.Bak_Coils_20261208 (rows before the move) · CoilMoves 'MOVE' + CoilManageLog 'TRANSFER' per coil (UserID 2124)
--   · stock recounted from the coil register like CoilImportService.RecountCoils (STORE-MAT main part + STORE-PANTA PartStocks).
--   Re-run = no-op (only rows still in STORE-MAT, CC07-2300-0012, IN, 0 KG are moved). Rollback: 148b_Panta_Move_CTK0472BC_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus' OR COL_LENGTH('Nexus.Coils', 'LabelName') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus after 148_Panta_MasterCoil.sql - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @user VARCHAR(20) = '2124', @mat INT = 1, @panta INT = 16;
DECLARE @from INT = (SELECT PartID FROM Nexus.Parts WHERE PartCode = 'CC07-2300-0012' AND IsActive = 1),
        @to   INT = (SELECT PartID FROM Nexus.Parts WHERE PartCode = 'CC07-2300-0011' AND IsActive = 1);
IF @from IS NULL OR @to IS NULL OR NOT EXISTS (SELECT 1 FROM Nexus.PartStocks WHERE StockID = @panta AND PartID = @to)
   OR (SELECT StockCode FROM Nexus.Stocks WHERE StockID = @mat) <> 'STORE-MAT' OR (SELECT StockCode FROM Nexus.Stocks WHERE StockID = @panta) <> 'STORE-PANTA'
BEGIN RAISERROR(N'parts / stocks not as expected - nothing was changed', 16, 1); RETURN; END

DECLARE @mv TABLE (CoilNo NVARCHAR(100) PRIMARY KEY, Kg DECIMAL(18, 3) NOT NULL, Label NVARCHAR(200) NOT NULL);
INSERT INTO @mv VALUES (N'CTK0472B', 8565, N'SPH440-OD 2.300 X 1219.00 X COIL'), (N'CTK0472C', 8990, N'SPH440-OD 2.300 X 1219.00 X COIL');

DECLARE @rows TABLE (CoilID INT PRIMARY KEY, CoilNo NVARCHAR(100), Kg DECIMAL(18, 3), OldKg DECIMAL(18, 3), Label NVARCHAR(200));
BEGIN TRAN;
    INSERT INTO @rows
    SELECT c.CoilID, c.CoilNo, m.Kg, c.WeightKG, m.Label
    FROM Nexus.Coils c WITH (UPDLOCK, HOLDLOCK) JOIN @mv m ON m.CoilNo = c.CoilNo
    WHERE c.StockID = @mat AND c.PartID = @from AND c.Status = 'IN' AND c.WeightKG = 0;

    IF OBJECT_ID('Nexus.Bak_Coils_20261208') IS NULL
        SELECT c.*, BackupDate = GETDATE() INTO Nexus.Bak_Coils_20261208 FROM Nexus.Coils c JOIN @rows r ON r.CoilID = c.CoilID;   -- join = no IDENTITY copied
    ELSE
        INSERT INTO Nexus.Bak_Coils_20261208 SELECT c.*, GETDATE() FROM Nexus.Coils c
        WHERE c.CoilID IN (SELECT CoilID FROM @rows) AND c.CoilID NOT IN (SELECT CoilID FROM Nexus.Bak_Coils_20261208);

    UPDATE c SET StockID = @panta, PartID = @to, WeightKG = r.Kg, LabelName = r.Label, UpdatedDate = GETDATE()
    FROM Nexus.Coils c JOIN @rows r ON r.CoilID = c.CoilID;
    DECLARE @moved INT = @@ROWCOUNT;

    INSERT INTO Nexus.CoilMoves (CoilID, Action, FromStockID, FromPartID, FromStatus, FromWeightKG, ToStockID, ToPartID, ToStatus, WeightKG, UserID)
    SELECT CoilID, 'MOVE', @mat, @from, 'IN', OldKg, @panta, @to, 'IN', Kg, @user FROM @rows;
    INSERT INTO Nexus.CoilManageLog (StockID, StockCode, PartID, PartCode, CoilID, CoilNo, MotherCoil, Action, Mode, WeightBefore, WeightAfter, Detail, Reason, UserID)
    SELECT @panta, 'STORE-PANTA', @to, 'CC07-2300-0011', CoilID, CoilNo, NULL, 'TRANSFER', NULL, OldKg, Kg,
           N'STORE-MAT CC07-2300-0012 -> STORE-PANTA CC07-2300-0011 (still at Penta, PentaOnlineStock 08-12-2026)', N'148b AP1', @user FROM @rows;

    -- recount like CoilImportService.RecountCoils (both stocks count coils)
    IF @moved > 0
    BEGIN
        UPDATE p SET CoilQuantity = x.n, StockQuantity = x.kg FROM Nexus.Parts p
        CROSS APPLY (SELECT COUNT(CASE WHEN Status = 'IN' THEN 1 END) n, ISNULL(SUM(CASE WHEN Status = 'IN' THEN WeightKG END), 0) kg FROM Nexus.Coils WHERE StockID = @mat AND PartID = @from) x
        WHERE p.PartID = @from;
        UPDATE s SET BoxQuantity = x.n, Quantity = x.kg FROM Nexus.PartStocks s
        CROSS APPLY (SELECT COUNT(CASE WHEN Status = 'IN' THEN 1 END) n, ISNULL(SUM(CASE WHEN Status = 'IN' THEN WeightKG END), 0) kg FROM Nexus.Coils WHERE StockID = @panta AND PartID = @to) x
        WHERE s.StockID = @panta AND s.PartID = @to;
    END
COMMIT;

SELECT Moved = @moved,
       MatPart = (SELECT CONCAT(StockQuantity, ' KG / ', CoilQuantity, ' coils') FROM Nexus.Parts WHERE PartID = @from),
       PantaPart = (SELECT CONCAT(Quantity, ' KG / ', BoxQuantity, ' coils') FROM Nexus.PartStocks WHERE StockID = @panta AND PartID = @to);
SELECT c.CoilID, c.CoilNo, c.StockID, c.PartID, c.WeightKG, c.Status, c.LabelName FROM Nexus.Coils c JOIN @mv m ON m.CoilNo = c.CoilNo;
GO
SET NOEXEC OFF;
GO
