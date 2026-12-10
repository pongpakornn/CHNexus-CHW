-- ============================================================================
-- 77_Steel_Form.sql : steel form of STORE-MAT / STORE-PANTA parts  (CHR-Nexus only)
--   Nexus.Parts.SteelForm  M = COIL · S = SLIT · C = SHEET  (NULL = not steel / unknown)
--   filled from the part name, only where still NULL and only for categories 4C (MAT) / 4L (PANTA):
--     ...TxWxL (numbers, no xC)          -> C  SHEET
--     ...TxWxC, width of the LAST xC >= 900 -> M  COIL   (full width, e.g. 1.4x1219xC)
--     ...TxWxC, width < 900              -> S  SLIT   (e.g. 1.6x90xC · 1.0x1219xC 1.0x210xC -> 210 -> S)
--   Store table grouped by MATERIAL: header = form · grade (COIL (M) - SPCC-SD)
--   receive / issue / unit (KG) / coil register unchanged · pipes not tagged yet
-- Safe to re-run. Rollback: 77_Steel_Form_rollback.sql
-- ============================================================================
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'Nexus.Parts', N'SteelForm') IS NULL
    ALTER TABLE Nexus.Parts ADD SteelForm CHAR(1) NULL CONSTRAINT CK_Parts_SteelForm CHECK (SteelForm IN ('M', 'S', 'C'));
GO
;WITH d AS (
    SELECT p.PartID, p.SteelForm, n.D,
           -- position of the last "xC" that ends the size (followed by end / space)
           LastXC = CASE WHEN n.D LIKE '%[0-9]xC' OR n.D LIKE '%[0-9]xC %' THEN LEN(n.D) - CHARINDEX(' CX', REVERSE(n.D)) END
    FROM Nexus.Parts p
    CROSS APPLY (SELECT REPLACE(REPLACE(UPPER(LTRIM(RTRIM(ISNULL(p.Description, N'')))), N' X', N'X'), N'X ', N'X') + N' ' AS D) n   -- "1.2 x 1500 x 1222" -> "1.2X1500X1222"
    WHERE p.SteelForm IS NULL AND p.Category IN ('4C', '4L')
), w AS (
    SELECT d.*, Pre = CASE WHEN LastXC > 0 THEN LEFT(D, LastXC - 1) END FROM d
), f AS (
    SELECT w.PartID, w.SteelForm,
           NewForm = CASE
               WHEN w.Pre IS NOT NULL THEN
                   CASE WHEN TRY_CAST(RIGHT(w.Pre, CHARINDEX('X', REVERSE(w.Pre) + 'X') - 1) AS DECIMAL(9, 2)) >= 900 THEN 'M'
                        WHEN TRY_CAST(RIGHT(w.Pre, CHARINDEX('X', REVERSE(w.Pre) + 'X') - 1) AS DECIMAL(9, 2)) > 0 THEN 'S' END
               WHEN w.D LIKE '%[0-9]X[0-9]%X[0-9]%' THEN 'C'
           END
    FROM w
)
UPDATE f SET SteelForm = NewForm WHERE NewForm IS NOT NULL;
PRINT CONCAT(N'steel form set: ', @@ROWCOUNT);
GO
CREATE OR ALTER VIEW Nexus.vw_StockMonitoring AS
WITH base AS (
    -- main stock: balance / max / min / remark live in Nexus.Parts
    SELECT s.StockID, s.UseMaxMin, s.MaxMinBasis, s.GroupBy, p.PartID,
           p.MaxQuantity AS QMAX, p.MinQuantity AS QMIN, ISNULL(p.StockQuantity, 0) AS Quantity, p.Remark AS RMK,
           CASE WHEN s.CountCoil = 1 THEN p.CoilQuantity ELSE CAST(NULL AS INT) END AS BOXQ,   -- KG stock: QTY (COIL) = coils scanned
           p.Category, p.Supplier, p.ImageFileName, p.PartCode, p.Description, p.PackSize, p.Status, p.Bin, p.Customer, p.PartA, p.PartNumber, p.Model, p.SteelForm
    FROM Nexus.Stocks s
    JOIN Nexus.Parts p ON s.IsMain = 1
    WHERE p.IsActive = 1 AND p.IsShowInMaster = 1 AND p.MainHidden = 0   -- 66: hidden rows stay in STORE-MAT (Master Data) but not in the Store table

    UNION ALL

    -- other stocks: balance per part in Nexus.PartStocks
    SELECT s.StockID, s.UseMaxMin, s.MaxMinBasis, s.GroupBy, p.PartID,
           ps.MaxQuantity, ps.MinQuantity, ps.Quantity, ps.Remark, ps.BoxQuantity,
           p.Category, p.Supplier, p.ImageFileName, p.PartCode, p.Description, p.PackSize, p.Status, p.Bin, p.Customer, p.PartA, p.PartNumber, p.Model, p.SteelForm
    FROM Nexus.PartStocks ps
    JOIN Nexus.Stocks s ON s.StockID = ps.StockID AND s.IsMain = 0 AND s.LiveSource IS NULL
    JOIN Nexus.Parts p  ON p.PartID  = ps.PartID
    WHERE p.IsActive = 1 AND ps.IsShow = 1

    UNION ALL

    -- TEMPORARY: stock shown live from the old StorePC program (read only)
    SELECT s.StockID, s.UseMaxMin, s.MaxMinBasis, s.GroupBy, l.PartID,
           l.QMAX, l.QMIN, l.Quantity, l.RMK, l.BOXQ,
           l.Category, l.Supplier, l.ImageFileName, l.PartCode, l.Description, l.PackSize, l.Status, l.Bin, l.Customer, l.PartA, l.PartNumber, l.Model, CAST(NULL AS CHAR(1))
    FROM Nexus.vw_StorePcLive l
    JOIN Nexus.Stocks s ON s.LiveSource = N'StorePC' AND s.IsMain = 0
),
calc AS (
    SELECT b.*,
           -- STOCK (BOX): other stocks keep their own box count (scan = +1 / -1 box), main stock = balance / pack size
           CASE WHEN b.BOXQ IS NOT NULL THEN b.BOXQ WHEN ISNULL(b.PackSize, 0) > 0 THEN CAST(FLOOR(b.Quantity / b.PackSize) AS INT) ELSE 0 END AS BoxQuantity
    FROM base b
)
SELECT
    c.StockID        AS StkId,
    c.PartID,
    c.Category       AS Category,
    c.Supplier       AS Supplier,
    c.ImageFileName  AS ImageFileName,
    c.PartCode       AS PartCode,
    c.Description    AS PartName,
    c.PackSize       AS PackSize,
    c.QMAX           AS [Max],
    c.QMIN           AS [Min],
    c.Quantity       AS QtyStkb,
    c.RMK            AS Remark,
    c.Status         AS Priority,
    c.Bin            AS Bin,
    c.Customer       AS Customer,
    c.PartA          AS PartA,
    c.PartNumber     AS PartNo,
    c.Model          AS Model,
    c.BoxQuantity    AS StockBox,
    c.Quantity       AS StockPcs,
    -- group header of the Store table: Category (default) / Customer / Supplier / Material
    -- fixed length (NVARCHAR(200)): Supplier is NVARCHAR(MAX) - a MAX GroupKey makes DISTINCT / ORDER BY ask for a huge memory grant
    CAST(CASE WHEN c.GroupBy = 'CUSTOMER' THEN ISNULL(NULLIF(c.Customer, ''), '-')
              WHEN c.GroupBy = 'SUPPLIER' THEN ISNULL(NULLIF(CAST(c.Supplier AS NVARCHAR(200)), ''), '-')
              -- 70: MATERIAL = steel grade = first word of the part name, cut at ',' or '(' (SPCE 3.2x100xC -> SPCE, SAPH45-P,440P -> SAPH45-P)
              -- 77: steel form first (COIL (M) / SLIT (S) / SHEET (C)), then the grade -> COIL (M) - SPCC-SD
              WHEN c.GroupBy = 'MATERIAL' THEN CASE c.SteelForm WHEN 'M' THEN N'COIL (M) - ' WHEN 'S' THEN N'SLIT (S) - ' WHEN 'C' THEN N'SHEET (C) - ' ELSE N'' END
                                               + ISNULL(NULLIF(LEFT(g.W, PATINDEX('%[,(]%', g.W + ',') - 1), ''), '-')
              ELSE ISNULL(NULLIF(c.Category, ''), '-') END AS NVARCHAR(200)) AS GroupKey,
    CASE
        WHEN c.UseMaxMin = 0 THEN 'NORMAL'      -- stock without Max/Min: plain rows (not the grey NO_CONFIG look)
        WHEN ISNULL(c.QMAX, 0) = 0 AND ISNULL(c.QMIN, 0) = 0 THEN 'NO_CONFIG'
        -- MAX / MIN compared with Quantity (stock unit) or with STOCK (BOX)
        WHEN (CASE WHEN c.MaxMinBasis IN ('BOX', 'COIL') THEN c.BoxQuantity ELSE c.Quantity END) < ISNULL(c.QMIN, 0) THEN 'UNDER_MIN'
        WHEN (CASE WHEN c.MaxMinBasis IN ('BOX', 'COIL') THEN c.BoxQuantity ELSE c.Quantity END) > ISNULL(c.QMAX, 0) AND ISNULL(c.QMAX, 0) > 0 THEN 'OVER_MAX'
        WHEN (CASE WHEN c.MaxMinBasis IN ('BOX', 'COIL') THEN c.BoxQuantity ELSE c.Quantity END) BETWEEN ISNULL(c.QMIN, 0) AND ISNULL(c.QMAX, 0) THEN 'NORMAL_GOOD'
        ELSE 'NORMAL'
    END AS StockStatus
FROM calc c
CROSS APPLY (SELECT LEFT(LTRIM(ISNULL(c.Description, '')), CHARINDEX(' ', LTRIM(ISNULL(c.Description, '')) + ' ') - 1) AS W) g;
GO
SET NOEXEC OFF;
