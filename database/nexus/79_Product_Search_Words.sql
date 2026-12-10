-- ============================================================================
-- 79_Product_Search_Words.sql : Master Data > Product Control search finds every row again (CHR-Nexus only)
--   Before: the whole search text had to appear as one piece -> 340 part names with a double space
--           ("BSD 16-20-P9.3-W8.5  09HMT01-0401") were not found when the user typed / pasted one space,
--           and "SPCC 1.2" (two words) found nothing.
--   Now:    the text is split into words (max 6); a part is shown when EVERY word appears in any column:
--           code, name, supplier, bin, category, customer, part A / B, part no, model, packing, QR,
--           custom fields (Nexus.PartFieldValues), coil no / master coil in stock.
--   Same result set shape as before (v.* + IS_SHOW_VIEW). No table / data change.
-- Rollback: 79_Product_Search_Words_rollback.sql (procedure as it was, script 66)
-- ============================================================================
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
-- @StkId: show only the parts in that stock (main = IsShowInMaster / other = row in Nexus.PartStocks), NULL = all
CREATE OR ALTER PROCEDURE Nexus.sp_GetPartForQR
    @SearchText NVARCHAR(100) = '',
    @StkId INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET @SearchText = ISNULL(TRIM(@SearchText), '');
    DECLARE @isMain BIT = ISNULL((SELECT IsMain FROM Nexus.Stocks WHERE StockID = @StkId), 0);
    -- 79: search words (spaces / tabs split, empty pieces dropped, max 6)
    DECLARE @w TABLE (W NVARCHAR(110) NOT NULL);
    INSERT INTO @w (W)
    SELECT TOP (6) N'%' + value + N'%' FROM STRING_SPLIT(REPLACE(@SearchText, CHAR(9), N' '), N' ') WHERE value <> N'';

    -- IS_SHOW_VIEW: SHOW/HIDE of the filtered stock (other stock = Nexus.PartStocks.IsShow / main or all = IsShowInMaster)
    SELECT v.*,
           CASE WHEN @StkId IS NOT NULL AND @isMain = 0
                THEN ISNULL((SELECT ps.IsShow FROM Nexus.PartStocks ps WHERE ps.StockID = @StkId AND ps.PartID = v.PartID), 1)
                -- main / all: in STORE-MAT and not hidden (MainHidden = HIDE that keeps the part in STORE-MAT, Master Data still lists it)
                ELSE CASE WHEN v.IsShowInMaster = 1 AND NOT EXISTS (SELECT 1 FROM Nexus.Parts hp WHERE hp.PartID = v.PartID AND hp.MainHidden = 1) THEN 1 ELSE 0 END END AS IS_SHOW_VIEW
    FROM Nexus.vw_PartQRReady v
    WHERE
        (@StkId IS NULL
         OR (@isMain = 1 AND v.IsShowInMaster = 1)
         OR (@isMain = 0 AND EXISTS (SELECT 1 FROM Nexus.PartStocks ps WHERE ps.StockID = @StkId AND ps.PartID = v.PartID)))
    -- every word must be found somewhere (no word = no filter)
    AND NOT EXISTS (
        SELECT 1 FROM @w x
        WHERE NOT (
               ISNULL(v.PartCode, '')       LIKE x.W
            OR ISNULL(v.Description, '')    LIKE x.W
            OR ISNULL(v.Supplier, '')       LIKE x.W
            OR ISNULL(v.Bin, '')            LIKE x.W
            OR ISNULL(v.Category, '')       LIKE x.W
            OR ISNULL(v.Customer, '')       LIKE x.W
            OR ISNULL(v.PartA, '')          LIKE x.W
            OR ISNULL(v.PartB, '')          LIKE x.W
            OR ISNULL(v.PartNumber, '')     LIKE x.W
            OR ISNULL(v.Model, '')          LIKE x.W
            OR ISNULL(v.PT_QR_DISPLAY, '')  LIKE x.W
            OR CAST(ISNULL(v.PackSize, 0) AS NVARCHAR(30)) LIKE x.W
            -- custom fields (ช่องกรอกเพิ่มเอง)
            OR EXISTS (SELECT 1 FROM Nexus.PartFieldValues pv WHERE pv.PartID = v.PartID AND pv.Value LIKE x.W)
            -- COIL NO / MASTER COIL of the coils in stock
            OR EXISTS (SELECT 1 FROM Nexus.Coils c
                       WHERE c.PartID = v.PartID AND c.Status = 'IN' AND (@StkId IS NULL OR c.StockID = @StkId)
                         AND (c.CoilNo LIKE x.W OR ISNULL(c.MotherCoil, '') LIKE x.W))
        )
    )
    ORDER BY Category ASC, PartCode ASC
    OPTION (MAX_GRANT_PERCENT = 5);   -- small memory grant: does not wait behind other queries (SQL Express)
END
GO
SET NOEXEC OFF;
