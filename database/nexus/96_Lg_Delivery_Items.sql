-- ============================================================================
-- 96_Lg_Delivery_Items.sql : DELIVERY & LOGISTICS > DELIVERY SCHEDULE v2  (CHR-Nexus only, add-only, safe to re-run)
--   LG.DsItems = parts the user SELECTS per customer (persist across months like WOF items; PartID NULL = imported part not in Nexus.Parts)
--   LG.DsCells = quantities keyed (ItemID, MonthRef, RowKind, Day) - editable in the grid and written by the import
--   MIGRATION (only when LG.DsItems is empty): LG.DsRows (91, test imports) -> items + cells. LG.DsRows / LG.DsFiles are NOT touched (kept as backup + import history).
--   Customer = Master.Customers.CustomerCode when the old sheet name equals a customer code / name, else the sheet name.
-- Rollback: 96_Lg_Delivery_Items_rollback.sql (drops DsCells + DsItems; edits made after this script are lost)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;  -- filtered indexes need these
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'LG.DsFiles', N'U') IS NULL BEGIN RAISERROR(N'Run 91_Lg_Delivery_Schedule.sql first - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'LG.DsItems', N'U') IS NULL
CREATE TABLE LG.DsItems (
    ItemID    INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_LG_DsItems PRIMARY KEY,
    Customer  NVARCHAR(100) NOT NULL,
    PartID    INT           NULL,
    PartNo    NVARCHAR(60)  NOT NULL,
    SortNo    INT           NOT NULL CONSTRAINT DF_LG_DsItems_Sort DEFAULT 0,
    PO        NVARCHAR(60)  NULL,
    OrderQty  DECIMAL(18,2) NULL,
    IsDeleted BIT           NOT NULL CONSTRAINT DF_LG_DsItems_Del DEFAULT 0,
    CreatedBy NVARCHAR(50)  NOT NULL,
    CreatedAt DATETIME      NOT NULL CONSTRAINT DF_LG_DsItems_At DEFAULT GETDATE()
);
GO
IF OBJECT_ID(N'LG.DsCells', N'U') IS NULL
CREATE TABLE LG.DsCells (
    ItemID    INT           NOT NULL CONSTRAINT FK_LG_DsCells_Item REFERENCES LG.DsItems(ItemID),
    MonthRef  DATE          NOT NULL,
    RowKind   VARCHAR(5)    NOT NULL CONSTRAINT CK_LG_DsCells_Kind CHECK (RowKind IN ('PLAN','ACTL','BAL','STOCK')),
    [Day]     TINYINT       NOT NULL CONSTRAINT CK_LG_DsCells_Day CHECK ([Day] BETWEEN 1 AND 31),
    Qty       DECIMAL(18,2) NOT NULL,
    UpdatedBy NVARCHAR(50)  NULL,
    UpdatedAt DATETIME      NOT NULL CONSTRAINT DF_LG_DsCells_At DEFAULT GETDATE(),
    CONSTRAINT PK_LG_DsCells PRIMARY KEY (ItemID, MonthRef, RowKind, [Day])
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_LG_DsItems_Cust' AND object_id = OBJECT_ID(N'LG.DsItems'))
    CREATE INDEX IX_LG_DsItems_Cust ON LG.DsItems (Customer, SortNo) WHERE IsDeleted = 0;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_LG_DsItems_Part' AND object_id = OBJECT_ID(N'LG.DsItems'))
    CREATE UNIQUE INDEX UX_LG_DsItems_Part ON LG.DsItems (Customer, PartID) WHERE IsDeleted = 0 AND PartID IS NOT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_LG_DsItems_PartNo' AND object_id = OBJECT_ID(N'LG.DsItems'))
    CREATE UNIQUE INDEX UX_LG_DsItems_PartNo ON LG.DsItems (Customer, PartNo) WHERE IsDeleted = 0 AND PartID IS NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_LG_DsCells_Month' AND object_id = OBJECT_ID(N'LG.DsCells'))
    CREATE INDEX IX_LG_DsCells_Month ON LG.DsCells (MonthRef) INCLUDE (ItemID);
GO
-- ---- migration of the 91 test imports (only into an empty LG.DsItems) ----
IF OBJECT_ID(N'LG.DsRows', N'U') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM LG.DsItems) AND EXISTS (SELECT 1 FROM LG.DsRows)
BEGIN
    -- sheet name -> customer code (Master.Customers code or name, case-insensitive) else the sheet name itself
    SELECT Sheet = r.Customer, Cust = ISNULL(mc.CustomerCode, r.Customer)
    INTO #cm
    FROM (SELECT DISTINCT Customer FROM LG.DsRows) r
    OUTER APPLY (SELECT TOP 1 c.CustomerCode FROM Master.Customers c
                 WHERE c.IsActive = 1 AND (UPPER(LTRIM(RTRIM(c.CustomerCode))) = UPPER(LTRIM(RTRIM(r.Customer))) OR UPPER(LTRIM(RTRIM(c.CustomerName))) = UPPER(LTRIM(RTRIM(r.Customer))))
                 ORDER BY CASE WHEN UPPER(LTRIM(RTRIM(c.CustomerCode))) = UPPER(LTRIM(RTRIM(r.Customer))) THEN 0 ELSE 1 END) mc;

    -- one block per (customer, part): first SortNo, latest PO / ORDER
    SELECT Cust = cm.Cust, PartNo = g.PartNo, MinSort = MIN(g.SortNo)
    INTO #g FROM LG.DsRows g JOIN #cm cm ON cm.Sheet = g.Customer GROUP BY cm.Cust, g.PartNo;

    -- PartID by Part Number, then Part Code (ignoring space - _ .); a PartID is used once per customer (Rn = 1)
    SELECT g.Cust, g.PartNo, g.MinSort, pid.PartID, Po = lp.PO, OrderQty = lp.OrderQty,
           Rn = ROW_NUMBER() OVER (PARTITION BY g.Cust, pid.PartID ORDER BY g.MinSort)
    INTO #m
    FROM #g g
    OUTER APPLY (SELECT TOP 1 p.PartID FROM Nexus.Parts p
                 WHERE p.IsActive = 1 AND (UPPER(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(p.PartNumber, ''), ' ', ''), '-', ''), '_', ''), '.', '')) = UPPER(REPLACE(REPLACE(REPLACE(REPLACE(g.PartNo, ' ', ''), '-', ''), '_', ''), '.', ''))
                                       OR UPPER(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(p.PartCode, ''), ' ', ''), '-', ''), '_', ''), '.', '')) = UPPER(REPLACE(REPLACE(REPLACE(REPLACE(g.PartNo, ' ', ''), '-', ''), '_', ''), '.', '')))
                 ORDER BY CASE WHEN UPPER(REPLACE(REPLACE(REPLACE(REPLACE(ISNULL(p.PartNumber, ''), ' ', ''), '-', ''), '_', ''), '.', '')) = UPPER(REPLACE(REPLACE(REPLACE(REPLACE(g.PartNo, ' ', ''), '-', ''), '_', ''), '.', '')) THEN 0 ELSE 1 END, p.PartID) pid
    OUTER APPLY (SELECT TOP 1 r.PO, r.OrderQty FROM LG.DsRows r JOIN #cm c2 ON c2.Sheet = r.Customer
                 WHERE c2.Cust = g.Cust AND r.PartNo = g.PartNo AND r.RowKind = 'PLAN' ORDER BY r.MonthRef DESC, r.SortNo) lp;

    INSERT INTO LG.DsItems (Customer, PartID, PartNo, SortNo, PO, OrderQty, CreatedBy)
    SELECT Cust, CASE WHEN Rn = 1 THEN PartID END, PartNo, ROW_NUMBER() OVER (PARTITION BY Cust ORDER BY MinSort, PartNo), Po, OrderQty, N'MIGRATION-96'
    FROM #m;

    -- cells: per (customer, part, month) the first block is used when a sheet repeated the part
    INSERT INTO LG.DsCells (ItemID, MonthRef, RowKind, [Day], Qty, UpdatedBy)
    SELECT i.ItemID, r.MonthRef, r.RowKind, r.[Day], r.Qty, N'MIGRATION-96'
    FROM LG.DsRows r
    JOIN #cm cm ON cm.Sheet = r.Customer
    JOIN LG.DsItems i ON i.Customer = cm.Cust AND i.PartNo = r.PartNo AND i.IsDeleted = 0
    WHERE r.SortNo = (SELECT MIN(r2.SortNo) FROM LG.DsRows r2 WHERE r2.MonthRef = r.MonthRef AND r2.Customer = r.Customer AND r2.PartNo = r.PartNo);

    SELECT Migrated = N'DsRows -> DsItems / DsCells',
           Customers = (SELECT COUNT(DISTINCT Customer) FROM LG.DsItems),
           Items = (SELECT COUNT(*) FROM LG.DsItems),
           ItemsMatchedToParts = (SELECT COUNT(*) FROM LG.DsItems WHERE PartID IS NOT NULL),
           ItemsNotInParts = (SELECT COUNT(*) FROM LG.DsItems WHERE PartID IS NULL),
           Cells = (SELECT COUNT(*) FROM LG.DsCells),
           OldRows = (SELECT COUNT(*) FROM LG.DsRows);
    DROP TABLE #cm, #g, #m;
END
GO
SELECT DsItems = OBJECT_ID(N'LG.DsItems'), DsCells = OBJECT_ID(N'LG.DsCells'), Items = (SELECT COUNT(*) FROM LG.DsItems), Cells = (SELECT COUNT(*) FROM LG.DsCells);
GO
SET NOEXEC OFF;
