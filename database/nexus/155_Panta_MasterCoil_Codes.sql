-- ============================================================================
-- 155_Panta_MasterCoil_Codes.sql : users' returned PANTA file, นนท์'s decisions 2026-12-10 (CHR-Nexus only) - run after 148 / 148b
--   @Commit = 0 (default) = DRY RUN: everything runs inside BEGIN TRAN ... ROLLBACK and prints the counts. Set @Commit = 1 to keep.
--   1) MASTER COIL NO MAT CODE: STORE-MAT does not slit these, the whole master coil is received with the SAME code as PANTA (AP3 / B1)
--      a) IsShowInMaster = 1 (MainHidden = 0) on the 63 PANTA parts of those coils -> a PICKLIST PANTA card / Panta-2 label that finds
--         the PANTA part is received into STORE-MAT under it (ScanProcessor.WrongStockPart no longer refuses it -> no NOT DEDUCTED)
--         replay of the 142 real label names scanned into STORE-MAT: 0 part changes
--      b) CX51006A-007 / -008 (SAPH60-P 6.0 x 168): coil register part CC08-6000-0001 (6.0x1100) -> CC08-6000-0016 (6.0x168, the
--         part the users' file names) + PartStocks(STORE-PANTA, CC08-6000-0016)
--      c) LabelName -> NULL on ART00299, CSV1568BC, DCAD7852A/B/C: their Penta name never finds a part (STAINLESS = 3 parts;
--         "20/20 1.6x..." / "45/45 1.0x..." glue the size to the grade) -> the card QR NAME falls back to the part name = exact match.
--         IMPORT PENTA STOCK apply fills LabelName again -> re-run this step after the next import (or fix GetPartByName).
--      d) CPV9423C: PANTA stock of CD02-0700-0008 = 1,763 KG / 0 coil but the register holds the master 3,115 KG -> recount from the
--         register (house rule: register = truth), else the whole master is SHORT -> NOT DEDUCTED
--   2) TWO CODES: only #69 13128537804-002 (master 13128537804, SPCE-SD 3.2 x 1085, 2,805 KG) -> new coil in STORE-PANTA, CD03-3200-0051
--      (#59 CXX0934B-5 unchanged)
--   3) CE02-0800-0039 -> CE02-0800-0038: #137 CRT2844C-1.-002 (master CTR2844C-2, 0.8 x 170, 700 KG) -> new coil in STORE-PANTA
--   4) SCGA440-45 1.4x230x730 scraps: not touched
--   Backups: Nexus.Bak_Parts_20261210 · Bak_Coils_20261210 · Bak_PartStocks_20261210 · CoilMoves + CoilManageLog per coil · SystemLogs (UserID 2124)
--   Re-run = no-op (every step checks the current state). Rollback: 155_Panta_MasterCoil_Codes_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus' OR COL_LENGTH('Nexus.Coils', 'LabelName') IS NULL
   OR (SELECT StockCode FROM Nexus.Stocks WHERE StockID = 1 AND IsMain = 1) <> 'STORE-MAT'
   OR (SELECT StockCode FROM Nexus.Stocks WHERE StockID = 16) <> 'STORE-PANTA'
BEGIN RAISERROR(N'Run on CHR-Nexus after 148 (STORE-MAT = 1 main, STORE-PANTA = 16) - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;   -- 1 = keep the changes (only after นนท์ approves the UPDATE items)
DECLARE @user VARCHAR(20) = '2124', @panta INT = 16;

DECLARE @flip TABLE (Code VARCHAR(50) PRIMARY KEY);
INSERT INTO @flip VALUES
('CC03-1600-0050'), ('CC03-2000-0048'), ('CC03-2300-0001'), ('CC03-2500-0002'), ('CC03-2900-0005'), ('CC03-3000-0010'),
('CC03-3200-0047'), ('CC03-3200-0067'), ('CC03-3600-0022'), ('CC03-4500-0002'), ('CC03-6000-0003'), ('CC03-6300-0001'),
('CC04-2900-0002'), ('CC05-2300-0001'), ('CC07-1600-0002'), ('CC07-2000-0002'), ('CC07-2000-0009'), ('CC07-2300-0011'),
('CC07-2600-0004'), ('CC07-4500-0024'), ('CC08-4000-0035'), ('CC08-6000-0001'), ('CC09-2300-0004'), ('CC11-3000-0052'),
('CC11-5000-0001'), ('CD01-0600-0016'), ('CD01-0800-0043'), ('CD01-1000-0012'), ('CD01-1000-0030'), ('CD01-1200-0049'),
('CD01-1400-0001'), ('CD01-1500-0014'), ('CD01-1600-0002'), ('CD01-2900-0005'), ('CD02-0700-0008'), ('CD03-0400-0006'),
('CD03-1600-0004'), ('CD03-2000-0019'), ('CD03-3200-0033'), ('CD07-1000-0006'), ('CD07-1200-0010'), ('CD07-1600-0001'),
('CD07-2000-0001'), ('CE01-2600-0001'), ('CE02-0800-0029'), ('CE02-1000-0056'), ('CE02-1000-0061'), ('CE02-1000-0065'),
('CE02-1600-0011'), ('CE02-2000-0002'), ('CE03-0700-0001'), ('CE03-1400-0002'), ('CE03-2000-0001'), ('CE06-0650-0007'),
('CE06-0700-0003'), ('CE06-1000-0016'), ('CE07-2300-0018'), ('CE08-1000-0003'), ('CF01-1600-0002'), ('CH01-6000-0007'),
('CH05-2000-0008'), ('CH05-2000-0012'), ('CC08-6000-0016');
DECLARE @noLabel TABLE (CoilNo NVARCHAR(100) PRIMARY KEY);
INSERT INTO @noLabel VALUES (N'ART00299'), (N'CSV1568BC'), (N'DCAD7852A'), (N'DCAD7852B'), (N'DCAD7852C');
DECLARE @new TABLE (CoilNo NVARCHAR(100) PRIMARY KEY, Mother NVARCHAR(100), Code VARCHAR(50), Kg DECIMAL(18, 3), Label NVARCHAR(200), Item NVARCHAR(40));
INSERT INTO @new VALUES
(N'13128537804-002', N'13128537804', 'CD03-3200-0051', 2805, N'SPCE-SD 3.200 X 1085.00 X COIL', N'TWO CODES #69'),
(N'CRT2844C-1.-002', N'CTR2844C-2', 'CE02-0800-0038', 700, N'SCGA270C-60 0.800 X 170.00 X COIL', N'CE02-0800-0039 #137');

DECLARE @p0001 INT = (SELECT PartID FROM Nexus.Parts WHERE PartCode = 'CC08-6000-0001' AND IsActive = 1),
        @p0016 INT = (SELECT PartID FROM Nexus.Parts WHERE PartCode = 'CC08-6000-0016' AND IsActive = 1),
        @pCpv  INT = (SELECT PartID FROM Nexus.Parts WHERE PartCode = 'CD02-0700-0008' AND IsActive = 1);
IF @p0001 IS NULL OR @p0016 IS NULL OR @pCpv IS NULL
   OR EXISTS (SELECT 1 FROM @new n WHERE (SELECT COUNT(*) FROM Nexus.Parts p WHERE p.PartCode = n.Code AND p.IsActive = 1) <> 1)
BEGIN RAISERROR(N'parts not as expected - nothing was changed', 16, 1); RETURN; END

DECLARE @nFlip INT = 0, @nMove INT = 0, @nLabel INT = 0, @nNew INT = 0, @nPs INT = 0, @nRecount INT = 0;
DECLARE @moved TABLE (CoilID INT PRIMARY KEY, CoilNo NVARCHAR(100), Mother NVARCHAR(100), Kg DECIMAL(18, 3));
DECLARE @recount TABLE (PartID INT PRIMARY KEY);

BEGIN TRAN;
    -- backups (first run only keeps the original values)
    IF OBJECT_ID('Nexus.Bak_Parts_20261210') IS NULL
        SELECT p.PartID, p.PartCode, p.IsShowInMaster, p.MainHidden, BackupDate = GETDATE() INTO Nexus.Bak_Parts_20261210
        FROM Nexus.Parts p JOIN @flip f ON f.Code = p.PartCode WHERE p.IsActive = 1 AND ISNULL(p.IsShowInMaster, 0) = 0;
    IF OBJECT_ID('Nexus.Bak_Coils_20261210') IS NULL
        SELECT c.*, BackupDate = GETDATE() INTO Nexus.Bak_Coils_20261210 FROM Nexus.Coils c
        JOIN (SELECT CoilNo FROM @noLabel UNION SELECT N'CX51006A-007' UNION SELECT N'CX51006A-008') k ON k.CoilNo = c.CoilNo   -- join = no IDENTITY copied
        WHERE c.StockID = @panta;
    IF OBJECT_ID('Nexus.Bak_PartStocks_20261210') IS NULL
        SELECT s.StockID, s.PartID, p.PartCode, s.Quantity, s.BoxQuantity, BackupDate = GETDATE() INTO Nexus.Bak_PartStocks_20261210
        FROM Nexus.PartStocks s JOIN Nexus.Parts p ON p.PartID = s.PartID
        WHERE s.StockID = @panta AND p.PartCode IN ('CC08-6000-0001', 'CC08-6000-0016', 'CD02-0700-0008', 'CD03-3200-0051', 'CE02-0800-0038');

    -- 1a) PANTA parts of the whole master coils -> also STORE-MAT parts (one active part per code only)
    UPDATE p SET IsShowInMaster = 1, MainHidden = 0
    FROM Nexus.Parts p JOIN @flip f ON f.Code = p.PartCode
    WHERE p.IsActive = 1 AND ISNULL(p.IsShowInMaster, 0) = 0
      AND (SELECT COUNT(*) FROM Nexus.Parts x WHERE x.PartCode = p.PartCode AND x.IsActive = 1) = 1;
    SET @nFlip = @@ROWCOUNT;

    -- 1b) CX51006A-007 / -008: CC08-6000-0001 -> CC08-6000-0016 in STORE-PANTA
    IF NOT EXISTS (SELECT 1 FROM Nexus.PartStocks WHERE StockID = @panta AND PartID = @p0016)
    BEGIN
        INSERT INTO Nexus.PartStocks (StockID, PartID, Quantity, MaxQuantity, MinQuantity, IsShow, REMARK) VALUES (@panta, @p0016, 0, 0, 0, 1, N'155');
        SET @nPs += 1;
    END
    INSERT INTO @moved
    SELECT c.CoilID, c.CoilNo, c.MotherCoil, c.WeightKG FROM Nexus.Coils c WITH (UPDLOCK, HOLDLOCK)
    WHERE c.CoilNo IN (N'CX51006A-007', N'CX51006A-008') AND c.StockID = @panta AND c.PartID = @p0001 AND c.Status = 'IN';
    UPDATE c SET PartID = @p0016, UpdatedDate = GETDATE() FROM Nexus.Coils c JOIN @moved m ON m.CoilID = c.CoilID;
    SET @nMove = @@ROWCOUNT;
    INSERT INTO Nexus.CoilMoves (CoilID, Action, FromStockID, FromPartID, FromStatus, FromWeightKG, ToStockID, ToPartID, ToStatus, WeightKG, UserID, MoveDate, Undone)
    SELECT CoilID, 'EDIT', @panta, @p0001, 'IN', Kg, @panta, @p0016, 'IN', Kg, @user, GETDATE(), 0 FROM @moved;
    INSERT INTO Nexus.CoilManageLog (StockID, StockCode, PartID, PartCode, CoilID, CoilNo, MotherCoil, Action, Mode, WeightBefore, WeightAfter, Detail, Reason, UserID)
    SELECT @panta, 'STORE-PANTA', @p0016, 'CC08-6000-0016', CoilID, CoilNo, Mother, 'EDIT', NULL, Kg, Kg,
           N'PD CODE CC08-6000-0001 (6.0x1100) -> CC08-6000-0016 (6.0x168, users'' PANTA file 2026-12-10)', N'155', @user FROM @moved;
    IF @nMove > 0 INSERT INTO @recount VALUES (@p0001), (@p0016);

    -- 1c) card QR NAME = part name for the 5 masters whose Penta name finds no part
    UPDATE c SET LabelName = NULL, UpdatedDate = GETDATE()
    FROM Nexus.Coils c JOIN @noLabel n ON n.CoilNo = c.CoilNo
    WHERE c.StockID = @panta AND c.Status = 'IN' AND c.LabelName IS NOT NULL;
    SET @nLabel = @@ROWCOUNT;

    -- 1d) CPV9423C: PANTA stock of CD02-0700-0008 from the register
    INSERT INTO @recount SELECT @pCpv WHERE NOT EXISTS (SELECT 1 FROM @recount WHERE PartID = @pCpv);

    -- 2) + 3) coils of the users' file that were never registered
    INSERT INTO Nexus.PartStocks (StockID, PartID, Quantity, MaxQuantity, MinQuantity, IsShow, REMARK)
    SELECT DISTINCT @panta, p.PartID, 0, 0, 0, 1, N'155' FROM @new n JOIN Nexus.Parts p ON p.PartCode = n.Code AND p.IsActive = 1
    WHERE NOT EXISTS (SELECT 1 FROM Nexus.Coils c WHERE c.CoilNo = n.CoilNo)
      AND NOT EXISTS (SELECT 1 FROM Nexus.PartStocks s WHERE s.StockID = @panta AND s.PartID = p.PartID);
    SET @nPs += @@ROWCOUNT;
    DECLARE @added TABLE (CoilID INT, CoilNo NVARCHAR(100), Mother NVARCHAR(100), PartID INT, Code VARCHAR(50), Kg DECIMAL(18, 3), Item NVARCHAR(40));
    INSERT INTO Nexus.Coils (CoilNo, MotherCoil, PartID, StockID, WeightKG, Status, ReceivedBy, LabelName, Remark)
    OUTPUT inserted.CoilID, inserted.CoilNo, inserted.MotherCoil, inserted.PartID, NULL, inserted.WeightKG, NULL INTO @added
    SELECT n.CoilNo, n.Mother, p.PartID, @panta, n.Kg, 'IN', @user, n.Label, N'155'
    FROM @new n JOIN Nexus.Parts p ON p.PartCode = n.Code AND p.IsActive = 1
    WHERE NOT EXISTS (SELECT 1 FROM Nexus.Coils c WHERE c.CoilNo = n.CoilNo);
    SET @nNew = @@ROWCOUNT;
    UPDATE a SET Code = n.Code, Item = n.Item FROM @added a JOIN @new n ON n.CoilNo = a.CoilNo;
    INSERT INTO Nexus.CoilMoves (CoilID, Action, FromStockID, FromPartID, FromStatus, FromWeightKG, ToStockID, ToPartID, ToStatus, WeightKG, UserID, MoveDate, Undone)
    SELECT CoilID, 'CREATE', NULL, NULL, NULL, NULL, @panta, PartID, 'IN', Kg, @user, GETDATE(), 0 FROM @added;
    INSERT INTO Nexus.CoilManageLog (StockID, StockCode, PartID, PartCode, CoilID, CoilNo, MotherCoil, Action, Mode, WeightBefore, WeightAfter, Detail, Reason, UserID)
    SELECT @panta, 'STORE-PANTA', PartID, Code, CoilID, CoilNo, Mother, 'ADD', NULL, 0, Kg, CONCAT(N'users'' PANTA file 2026-12-10 ', Item), N'155', @user FROM @added;
    INSERT INTO @recount SELECT DISTINCT a.PartID FROM @added a WHERE NOT EXISTS (SELECT 1 FROM @recount r WHERE r.PartID = a.PartID);

    -- recount like CoilImportService.RecountCoils (STORE-PANTA counts coils: BoxQuantity = coils IN, Quantity = KG IN)
    SELECT Recount = p.PartCode, QtyBefore = s.Quantity, CoilsBefore = s.BoxQuantity, QtyAfter = x.kg, CoilsAfter = x.n
    FROM Nexus.PartStocks s JOIN @recount r ON r.PartID = s.PartID JOIN Nexus.Parts p ON p.PartID = s.PartID
    CROSS APPLY (SELECT COUNT(CASE WHEN Status = 'IN' THEN 1 END) n, ISNULL(SUM(CASE WHEN Status = 'IN' THEN WeightKG END), 0) kg
                 FROM Nexus.Coils WHERE StockID = @panta AND PartID = s.PartID) x
    WHERE s.StockID = @panta ORDER BY p.PartCode;
    UPDATE s SET BoxQuantity = x.n, Quantity = x.kg, UpdatedDate = GETDATE()
    FROM Nexus.PartStocks s JOIN @recount r ON r.PartID = s.PartID
    CROSS APPLY (SELECT COUNT(CASE WHEN Status = 'IN' THEN 1 END) n, ISNULL(SUM(CASE WHEN Status = 'IN' THEN WeightKG END), 0) kg
                 FROM Nexus.Coils WHERE StockID = @panta AND PartID = s.PartID) x
    WHERE s.StockID = @panta AND (s.BoxQuantity <> x.n OR s.Quantity <> x.kg);
    SET @nRecount = @@ROWCOUNT;

    IF @nFlip + @nMove + @nLabel + @nNew + @nPs + @nRecount > 0
        INSERT INTO Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate, ComputerName)
        VALUES (@user, 'PANTA_MASTERCOIL', CONCAT(N'users'' PANTA file 2026-12-10: STORE-MAT parts ', @nFlip, N' | coil part 0001->0016 ', @nMove,
                N' | LabelName cleared ', @nLabel, N' | new coils ', @nNew, N' | PartStocks added ', @nPs, N' | recounted ', @nRecount),
                N'155_Panta_MasterCoil_Codes', GETDATE(), HOST_NAME());

    SELECT Mode = CASE WHEN @Commit = 1 THEN 'COMMIT' ELSE 'DRY RUN (rolled back)' END,
           StoreMatParts_1a = @nFlip, FlipWanted = (SELECT COUNT(*) FROM @flip), CoilPartFixed_1b = @nMove, LabelCleared_1c = @nLabel,
           NewCoils_2_3 = @nNew, PantaPartStocksAdded = @nPs, Recounted = @nRecount;
    SELECT c.CoilID, c.CoilNo, c.MotherCoil, p.PartCode, c.WeightKG, c.Status, c.LabelName FROM Nexus.Coils c JOIN Nexus.Parts p ON p.PartID = c.PartID
    WHERE c.CoilNo IN (SELECT CoilNo FROM @new UNION SELECT CoilNo FROM @noLabel UNION SELECT N'CX51006A-007' UNION SELECT N'CX51006A-008') AND c.StockID = @panta;
IF @Commit = 1 COMMIT; ELSE ROLLBACK;
GO
SET NOEXEC OFF;
GO
