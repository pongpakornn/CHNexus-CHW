-- ============================================================================
-- 148_Panta_MasterCoil.sql : PANTA master coil scanning + users' NO PD CODE list (CHR-Nexus only) - additive, safe to re-run
--   นนท์ 2026-12-08 (PLAN-panta-mastercoil.md: C1 + additive data; AP1 / AP2 / AP3-B1 NOT in here)
--   1) Nexus.Coils + LabelName NVARCHAR(200) NULL = Penta MAT_SPEC + " " + DESCRIPTION, filled by IMPORT PENTA STOCK apply
--      (PRINT PICK LIST cards of STORE-PANTA put it in the QR NAME so Picklist-Panta finds the STORE-MAT part)
--   2) parts that exist but are not in STORE-PANTA -> PartStocks(16, part, 0 KG) (REMARK '148'):
--      CC07-3200-0001, CC07-3200-0009 (users' NO PD CODE) + CE03-1400-0012, CD03-0400-0008, CC11-2000-0005, CC03-1600-0045 (OTHER STOCK O3)
--   3) 6 codes only in ERP .10 SD05PDDS (copied with SELECT on 2026-12-08) -> new Nexus.Parts like script 54
--      (Category 4L, 0 qty / MAX / MIN, Bin N/A, QRCode = code, SteelForm from FPDCOLOR COIL=M SLIT=S, Unit from FUNITM Kgs.=KG Ton=TON)
--      + PartStocks(16). Remark '148 PANTA from ERP' marks them for the rollback.
--      CE02-0800-0039 is NOT in ERP -> never created here (users must check the code).
--   Existing rows are never updated. Rollback: 148_Panta_MasterCoil_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus'
BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH('Nexus.Coils', 'LabelName') IS NULL
    ALTER TABLE Nexus.Coils ADD LabelName NVARCHAR(200) NULL;
GO
DECLARE @panta INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = 'STORE-PANTA');
IF @panta IS NULL OR @panta <> 16
BEGIN RAISERROR(N'STORE-PANTA is not StockID 16 - parts not added', 16, 1); RETURN; END

DECLARE @erp TABLE (Code VARCHAR(50) PRIMARY KEY, Name NVARCHAR(400) NOT NULL, Form CHAR(1) NOT NULL, Unit NVARCHAR(40) NOT NULL);
INSERT INTO @erp VALUES
('CC03-3600-0022', N'SPHC-P 3.6x1108xC', 'M', N'KG'),
('CC10-5000-0007', N'SPHF540-P/O  5.0x1219xC', 'M', N'KG'),
('CD01-1000-0012', N'SPCEN-SD(SPC270E -SD)1.0x1150xC', 'M', N'TON'),
('CD03-0400-0006', N'SPCEN-SD(SPC270E-SD) 0.4x1219xC', 'M', N'TON'),
('CE02-0800-0038', N'SCGA270C-60  0.8x280xC', 'S', N'KG'),
('CE07-2300-0018', N'SGAC45 45/45 2.3x1325xC', 'M', N'KG');
DECLARE @add TABLE (Code VARCHAR(50) PRIMARY KEY);
INSERT INTO @add VALUES ('CC07-3200-0001'), ('CC07-3200-0009'), ('CE03-1400-0012'), ('CD03-0400-0008'), ('CC11-2000-0005'), ('CC03-1600-0045');
INSERT INTO @add SELECT Code FROM @erp;

DECLARE @newParts INT, @newStocks INT;
BEGIN TRAN;
    INSERT INTO Nexus.Parts (PartCode, Description, PackSize, QRCode, MaxQuantity, MinQuantity, Category, Bin, StockQuantity, IsActive, IsShowInMaster, SteelForm, Unit, Remark)
    SELECT e.Code, e.Name, 0, e.Code, 0, 0, '4L', 'N/A', 0, 1, 0, e.Form, e.Unit, N'148 PANTA from ERP'
    FROM @erp e WHERE NOT EXISTS (SELECT 1 FROM Nexus.Parts p WHERE p.PartCode = e.Code);
    SET @newParts = @@ROWCOUNT;

    -- one active part per code only (a duplicate code is left for a person to decide)
    INSERT INTO Nexus.PartStocks (StockID, PartID, Quantity, MaxQuantity, MinQuantity, IsShow, REMARK)
    SELECT @panta, p.PartID, 0, 0, 0, 1, N'148'
    FROM @add a JOIN Nexus.Parts p ON p.PartCode = a.Code AND ISNULL(p.IsActive, 1) = 1
    WHERE (SELECT COUNT(*) FROM Nexus.Parts x WHERE x.PartCode = a.Code AND ISNULL(x.IsActive, 1) = 1) = 1
      AND NOT EXISTS (SELECT 1 FROM Nexus.PartStocks s WHERE s.PartID = p.PartID AND s.StockID = @panta);
    SET @newStocks = @@ROWCOUNT;
COMMIT;

SELECT NewParts = @newParts, NewPantaPartStocks = @newStocks,
       CodesInPanta = (SELECT COUNT(*) FROM @add a WHERE EXISTS (SELECT 1 FROM Nexus.Parts p JOIN Nexus.PartStocks s ON s.PartID = p.PartID AND s.StockID = @panta WHERE p.PartCode = a.Code)),
       CodesWanted = (SELECT COUNT(*) FROM @add),
       HasLabelName = CASE WHEN COL_LENGTH('Nexus.Coils', 'LabelName') IS NOT NULL THEN 1 ELSE 0 END,
       CE02_0800_0039 = (SELECT COUNT(*) FROM Nexus.Parts WHERE PartCode = 'CE02-0800-0039');
GO
SET NOEXEC OFF;
GO
