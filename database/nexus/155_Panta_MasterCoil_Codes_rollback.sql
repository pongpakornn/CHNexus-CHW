-- ============================================================================
-- 155_Panta_MasterCoil_Codes_rollback.sql : undo 155 (CHR-Nexus only) - @Commit = 0 = dry run (ROLLBACK), 1 = keep
--   1a) IsShowInMaster / MainHidden back from Nexus.Bak_Parts_20261210, only for parts not yet used in STORE-MAT (0 KG, no coil IN there)
--   1b) CX51006A-007 / -008 back to CC08-6000-0016 -> CC08-6000-0001 while still IN STORE-PANTA
--   1c) LabelName back from Nexus.Bak_Coils_20261210 where it is still NULL
--   2/3) new coils (Remark '155') removed while still IN STORE-PANTA and never scanned; PartStocks REMARK '155' removed while empty
--   PartStocks of the 5 recounted parts: recounted again from the register (CD02-0700-0008 back to its backup values)
--   Rows already used are kept and listed. Backup tables are kept.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID('Nexus.Bak_Parts_20261210') IS NULL OR OBJECT_ID('Nexus.Bak_Coils_20261210') IS NULL OR OBJECT_ID('Nexus.Bak_PartStocks_20261210') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus after 155 was committed (backup tables missing) - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
DECLARE @user VARCHAR(20) = '2124', @panta INT = 16;
DECLARE @p0001 INT = (SELECT PartID FROM Nexus.Parts WHERE PartCode = 'CC08-6000-0001' AND IsActive = 1),
        @p0016 INT = (SELECT PartID FROM Nexus.Parts WHERE PartCode = 'CC08-6000-0016' AND IsActive = 1);
DECLARE @nParts INT, @nBack INT, @nLabel INT, @nDel INT, @nPs INT;
DECLARE @back TABLE (CoilID INT PRIMARY KEY, CoilNo NVARCHAR(100), Mother NVARCHAR(100), Kg DECIMAL(18, 3));
DECLARE @gone TABLE (CoilID INT PRIMARY KEY, PartID INT);

BEGIN TRAN;
    SELECT KeptUsedInStoreMat = p.PartCode FROM Nexus.Parts p JOIN Nexus.Bak_Parts_20261210 b ON b.PartID = p.PartID
    WHERE p.IsShowInMaster = 1 AND (ISNULL(p.StockQuantity, 0) <> 0 OR EXISTS (SELECT 1 FROM Nexus.Coils c WHERE c.PartID = p.PartID AND c.StockID = 1 AND c.Status = 'IN'));
    UPDATE p SET IsShowInMaster = b.IsShowInMaster, MainHidden = b.MainHidden
    FROM Nexus.Parts p JOIN Nexus.Bak_Parts_20261210 b ON b.PartID = p.PartID
    WHERE p.IsShowInMaster = 1 AND ISNULL(p.StockQuantity, 0) = 0
      AND NOT EXISTS (SELECT 1 FROM Nexus.Coils c WHERE c.PartID = p.PartID AND c.StockID = 1 AND c.Status = 'IN');
    SET @nParts = @@ROWCOUNT;

    INSERT INTO @back SELECT c.CoilID, c.CoilNo, c.MotherCoil, c.WeightKG FROM Nexus.Coils c WITH (UPDLOCK, HOLDLOCK)
    WHERE c.CoilNo IN (N'CX51006A-007', N'CX51006A-008') AND c.StockID = @panta AND c.PartID = @p0016 AND c.Status = 'IN';
    UPDATE c SET PartID = @p0001, UpdatedDate = GETDATE() FROM Nexus.Coils c JOIN @back b ON b.CoilID = c.CoilID;
    SET @nBack = @@ROWCOUNT;
    INSERT INTO Nexus.CoilMoves (CoilID, Action, FromStockID, FromPartID, FromStatus, FromWeightKG, ToStockID, ToPartID, ToStatus, WeightKG, UserID, MoveDate, Undone)
    SELECT CoilID, 'EDIT', @panta, @p0016, 'IN', Kg, @panta, @p0001, 'IN', Kg, @user, GETDATE(), 0 FROM @back;
    INSERT INTO Nexus.CoilManageLog (StockID, StockCode, PartID, PartCode, CoilID, CoilNo, MotherCoil, Action, Mode, WeightBefore, WeightAfter, Detail, Reason, UserID)
    SELECT @panta, 'STORE-PANTA', @p0001, 'CC08-6000-0001', CoilID, CoilNo, Mother, 'EDIT', NULL, Kg, Kg, N'rollback 155: CC08-6000-0016 -> CC08-6000-0001', N'155 rollback', @user FROM @back;

    UPDATE c SET LabelName = b.LabelName, UpdatedDate = GETDATE()
    FROM Nexus.Coils c JOIN Nexus.Bak_Coils_20261210 b ON b.CoilID = c.CoilID
    WHERE c.LabelName IS NULL AND b.LabelName IS NOT NULL AND c.StockID = @panta AND c.Status = 'IN';
    SET @nLabel = @@ROWCOUNT;

    INSERT INTO @gone SELECT c.CoilID, c.PartID FROM Nexus.Coils c
    WHERE c.Remark = N'155' AND c.StockID = @panta AND c.Status = 'IN'
      AND NOT EXISTS (SELECT 1 FROM Nexus.CoilMoves m WHERE m.CoilID = c.CoilID AND (m.ScanTransactionID IS NOT NULL OR m.Action <> 'CREATE'));
    SELECT KeptUsedCoil = c.CoilNo FROM Nexus.Coils c WHERE c.Remark = N'155' AND c.CoilID NOT IN (SELECT CoilID FROM @gone);
    DELETE m FROM Nexus.CoilMoves m JOIN @gone g ON g.CoilID = m.CoilID;
    DELETE c FROM Nexus.Coils c JOIN @gone g ON g.CoilID = c.CoilID;
    SET @nDel = @@ROWCOUNT;

    DELETE s FROM Nexus.PartStocks s
    WHERE s.StockID = @panta AND s.REMARK = N'155'
      AND NOT EXISTS (SELECT 1 FROM Nexus.Coils c WHERE c.PartID = s.PartID AND c.StockID = @panta);
    SET @nPs = @@ROWCOUNT;

    -- recount the parts 155 recounted; CD02-0700-0008 back to its backup values (it never had a coil-based count)
    UPDATE s SET BoxQuantity = x.n, Quantity = x.kg, UpdatedDate = GETDATE()
    FROM Nexus.PartStocks s JOIN Nexus.Bak_PartStocks_20261210 b ON b.StockID = s.StockID AND b.PartID = s.PartID
    CROSS APPLY (SELECT COUNT(CASE WHEN Status = 'IN' THEN 1 END) n, ISNULL(SUM(CASE WHEN Status = 'IN' THEN WeightKG END), 0) kg
                 FROM Nexus.Coils WHERE StockID = @panta AND PartID = s.PartID) x
    WHERE s.StockID = @panta AND b.PartCode <> 'CD02-0700-0008';
    UPDATE s SET BoxQuantity = b.BoxQuantity, Quantity = b.Quantity, UpdatedDate = GETDATE()
    FROM Nexus.PartStocks s JOIN Nexus.Bak_PartStocks_20261210 b ON b.StockID = s.StockID AND b.PartID = s.PartID
    WHERE s.StockID = @panta AND b.PartCode = 'CD02-0700-0008'
      AND NOT EXISTS (SELECT 1 FROM Nexus.CoilMoves m JOIN Nexus.Coils c ON c.CoilID = m.CoilID WHERE c.PartID = s.PartID AND m.MoveDate > b.BackupDate);

    INSERT INTO Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate, ComputerName)
    VALUES (@user, 'PANTA_MASTERCOIL', CONCAT(N'rollback 155: STORE-MAT parts back ', @nParts, N' | coil part back ', @nBack, N' | LabelName back ', @nLabel,
            N' | new coils removed ', @nDel, N' | PartStocks removed ', @nPs), N'155_Panta_MasterCoil_Codes_rollback', GETDATE(), HOST_NAME());
    SELECT Mode = CASE WHEN @Commit = 1 THEN 'COMMIT' ELSE 'DRY RUN (rolled back)' END,
           PartsBack = @nParts, CoilPartBack = @nBack, LabelBack = @nLabel, NewCoilsRemoved = @nDel, PartStocksRemoved = @nPs;
IF @Commit = 1 COMMIT; ELSE ROLLBACK;
GO
SET NOEXEC OFF;
GO
