-- ============================================================================
-- 83_Mat_Category_4C_Coil.sql : STORE-MAT back to category 4C, every MAT / PANTA part typed COIL (M)  (CHR-Nexus only)
--   นนท์ 2026-11-28: "Store-Mat เป็น 4C ทั้งหมดเหมือนเดิม แล้วกำหนด Type เป็น Coil ไว้ทุกตัว (เดี๋ยวไล่เรียบเรียงใหม่)"
--   1) parts shown in STORE-MAT (main stock, IsShowInMaster = 1) with another category -> 4C
--      (checked: 4 rows GENERAL / SPHC / SPHC-P, all steel coils)
--   2) SteelForm = 'M' (COIL) for every part shown in STORE-MAT and every part in STORE-PANTA
--   Old values are kept in Nexus.Parts_Bak83 (PartID, Category, SteelForm) for the rollback.
-- Rollback: 83_Mat_Category_4C_Coil_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'Nexus.Parts_Bak83', N'U') IS NULL
    CREATE TABLE Nexus.Parts_Bak83 (PartID INT NOT NULL PRIMARY KEY, Category NVARCHAR(100) NULL, SteelForm CHAR(1) NULL, SavedAt DATETIME NOT NULL DEFAULT GETDATE());
GO
DECLARE @panta INT = (SELECT StockID FROM Nexus.Stocks WHERE StockCode = 'STORE-PANTA');
DECLARE @t TABLE (PartID INT PRIMARY KEY);
INSERT INTO @t SELECT PartID FROM Nexus.Parts WHERE IsActive = 1 AND IsShowInMaster = 1
UNION SELECT p.PartID FROM Nexus.Parts p JOIN Nexus.PartStocks s ON s.PartID = p.PartID AND s.StockID = @panta WHERE p.IsActive = 1;

BEGIN TRAN;
    INSERT INTO Nexus.Parts_Bak83 (PartID, Category, SteelForm)
    SELECT p.PartID, p.Category, p.SteelForm FROM Nexus.Parts p JOIN @t t ON t.PartID = p.PartID
    WHERE NOT EXISTS (SELECT 1 FROM Nexus.Parts_Bak83 b WHERE b.PartID = p.PartID);

    UPDATE p SET Category = N'4C' FROM Nexus.Parts p
    WHERE p.IsActive = 1 AND p.IsShowInMaster = 1 AND ISNULL(p.Category, N'') <> N'4C';
    DECLARE @cat INT = @@ROWCOUNT;

    UPDATE p SET SteelForm = 'M' FROM Nexus.Parts p JOIN @t t ON t.PartID = p.PartID WHERE ISNULL(p.SteelForm, '') <> 'M';
    DECLARE @form INT = @@ROWCOUNT;
COMMIT;
SELECT CategoryTo4C = @cat, SteelFormToCoil = @form, PartsInScope = (SELECT COUNT(*) FROM @t);
GO
SET NOEXEC OFF;
