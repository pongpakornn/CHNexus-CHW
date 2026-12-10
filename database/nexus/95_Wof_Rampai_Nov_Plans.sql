-- ============================================================================
-- 95_Wof_Rampai_Nov_Plans.sql : WORK ORDER FOLLOW data setup for RAMPAI, Nov 2026  (CHR-Nexus only, CHANGES DATA)
--   Asked by นนท์ 2026-11-29.
--   1. Active WOF plans of UserID '2124' -> owner '01734' (RAMPAI). IsDeleted = 1 plans untouched.
--      Stops (nothing changed) if 01734 already owns an active plan of the same customer (UX_WoPlans_OwnerCustomer).
--      PC.WoEditors untouched: the app treats the owner as editor by OwnerUserID (WorkOrderFollowController.CanEdit), not via WoEditors.
--   2. Every customer with EDP plan cards in Nov 2026 (EDP.PlanCards.PT_ID -> Nexus.Parts.Customer trimmed):
--      01734 gets an active plan (existing one reused). Like the app (Create): customer must be active in Master.Customers,
--      CustomerName = Master.Customers name (blank -> code). Customers not in Master.Customers are SKIPPED and printed.
--      Each distinct active EDP Nov part not yet visible in Nov on that plan is added like AddItem: FromMonth = 2026-11-01,
--      SortNo = MAX + 1.. (order PartCode, PartID), part fields trimmed/clipped like the controller, PackSize <= 0 -> NULL.
--      Plans with a SENT/APPROVED W/O in Nov or later get no new parts (app ItemGuard/LockedFrom).
--      No PC.WoMonths row is written: W/O #1 is an implicit DRAFT until first write (WorkOrderFollowService.Wos).
--   3. Nov W/O #1 cells of the visible Nov parts of those 01734 plans, like SyncAuto:
--      PROD_D / PROD_N = SUM(QTY_ACT) of EDP cards IS_DONE = 1 by PLH_DATE day; SHIFT 'DAY' or 'D' -> PROD_D, 'NIGHT' or 'N' -> PROD_N
--        (EDP stores DAY/NIGHT; SyncAuto filters 'D'/'N' only = app bug, reported separately). Upsert only, days with data.
--      ST = daily scan IN (not cancelled) of stock STORE-FG; days with qty > 0 upserted, stale non-manual ST cells deleted.
--      IsManual = 1 cells never touched. W/O #1 SENT/APPROVED -> plan skipped. DEL / PL / OR / WO / ORDER not touched.
-- MARKER: every row this script creates / changes is logged in PC.Wof95Log (created here, ADD-only):
--   OWNER (PlanID, OldOwner) · PLAN (PlanID) · ITEM (ItemID, PlanID) · CELL (ItemID, MonthStart, WoSeq, RowKey, Day, Action, OldQty, NewQty).
--   95_Wof_Rampai_Nov_Plans_rollback.sql reads only that table.
-- DRY-RUN: default @Commit = 0 -> runs everything, prints counts, then ROLLBACK (log table too). Set @Commit = 1 to keep.
-- Safe to re-run: done steps change nothing; cells are recomputed and only real changes are logged.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'PC.WoPlans', N'U') IS NULL OR COL_LENGTH(N'PC.WoItems', N'FromMonth') IS NULL
   OR COL_LENGTH(N'PC.WoCells', N'IsManual') IS NULL OR COL_LENGTH(N'PC.WoCells', N'WoSeq') IS NULL
BEGIN RAISERROR(N'Run 62, 63, 90 and 92 first - nothing was changed', 16, 1); SET NOEXEC ON; END
GO

BEGIN TRAN;
IF OBJECT_ID(N'PC.Wof95Log', N'U') IS NULL
CREATE TABLE PC.Wof95Log (
    LogID      INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Wof95Log PRIMARY KEY,
    Kind       VARCHAR(10)   NOT NULL,          -- OWNER / PLAN / ITEM / CELL
    PlanID     INT           NULL,
    ItemID     INT           NULL,
    MonthStart DATE          NULL,
    WoSeq      TINYINT       NULL,
    RowKey     VARCHAR(8)    NULL,
    [Day]      TINYINT       NULL,
    [Action]   VARCHAR(10)   NULL,              -- CELL: INSERT / UPDATE / DELETE
    OldOwner   NVARCHAR(50)  NULL,
    OldQty     DECIMAL(18,3) NULL,              -- NULL = cell did not exist
    NewQty     DECIMAL(18,3) NULL,              -- NULL = cell deleted
    LoggedAt   DATETIME2(0)  NOT NULL CONSTRAINT DF_Wof95Log_At DEFAULT (SYSDATETIME())
);
GO

IF @@TRANCOUNT = 0 BEGIN RAISERROR(N'Transaction lost (previous batch failed) - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;                         -- 0 = dry-run (ROLLBACK), 1 = keep
DECLARE @m DATE = '20261101', @next DATE = '20261201', @old NVARCHAR(50) = N'2124', @new NVARCHAR(50) = N'01734', @n INT;
DECLARE @from INT = ISNULL((SELECT MAX(LogID) FROM PC.Wof95Log), 0);   -- summary = log rows of this run

IF NOT EXISTS (SELECT 1 FROM Nexus.Users WHERE UserID = @new AND ISNULL(IsLocked, 0) = 0)
    THROW 50001, N'User 01734 not found or locked - nothing was changed', 1;
DECLARE @fg INT = (SELECT TOP (1) StockID FROM Nexus.Stocks WHERE StockCode = N'STORE-FG');
IF @fg IS NULL THROW 50002, N'Stock STORE-FG not found - nothing was changed', 1;

-- ---------------------------------------------------------------- 1. owner 2124 -> 01734
PRINT N'--- 1. OWNER 2124 -> 01734 ---';
IF EXISTS (SELECT 1 FROM PC.WoPlans o JOIN PC.WoPlans n ON n.CustomerCode = o.CustomerCode AND n.OwnerUserID = @new AND n.IsDeleted = 0
           WHERE o.OwnerUserID = @old AND o.IsDeleted = 0)
    THROW 50003, N'01734 already has an active plan for a customer that 2124 owns (UX_WoPlans_OwnerCustomer) - nothing was changed', 1;
UPDATE PC.WoPlans SET OwnerUserID = @new, UpdatedAt = SYSDATETIME()
    OUTPUT 'OWNER', inserted.PlanID, @old INTO PC.Wof95Log (Kind, PlanID, OldOwner)
    WHERE OwnerUserID = @old AND IsDeleted = 0;
SET @n = @@ROWCOUNT; PRINT N'plans reassigned: ' + CAST(@n AS NVARCHAR(10));

-- ---------------------------------------------------------------- 2a. customers / plans
PRINT N'--- 2. PLANS + PARTS ---';
CREATE TABLE #edp (PartID INT PRIMARY KEY, Cust NVARCHAR(200) COLLATE DATABASE_DEFAULT NOT NULL);
INSERT INTO #edp (PartID, Cust)
SELECT p.PartID, LTRIM(RTRIM(p.Customer))
FROM Nexus.Parts p
WHERE p.IsActive = 1 AND NULLIF(LTRIM(RTRIM(p.Customer)), N'') IS NOT NULL
  AND EXISTS (SELECT 1 FROM EDP.PlanCards d JOIN EDP.PlanHeaders h ON h.PLH_ID = d.PLH_ID
              WHERE d.PT_ID = p.PartID AND h.PLH_DATE >= @m AND h.PLH_DATE < @next);

SELECT DISTINCT e.Cust AS SkippedCustomer_NotInMasterCustomers
FROM #edp e WHERE NOT EXISTS (SELECT 1 FROM Master.Customers mc WHERE mc.CustomerCode = e.Cust AND mc.IsActive = 1);

INSERT INTO PC.WoPlans (OwnerUserID, CustomerCode, CustomerName)
    OUTPUT 'PLAN', inserted.PlanID INTO PC.Wof95Log (Kind, PlanID)
SELECT @new, mc.CustomerCode, ISNULL(NULLIF(LTRIM(RTRIM(mc.CustomerName)), N''), mc.CustomerCode)
FROM Master.Customers mc
WHERE mc.IsActive = 1 AND mc.CustomerCode IN (SELECT Cust FROM #edp)
  AND NOT EXISTS (SELECT 1 FROM PC.WoPlans w WHERE w.OwnerUserID = @new AND w.CustomerCode = mc.CustomerCode AND w.IsDeleted = 0);
SET @n = @@ROWCOUNT; PRINT N'plans created: ' + CAST(@n AS NVARCHAR(10));

CREATE TABLE #plan (PlanID INT PRIMARY KEY, Cust NVARCHAR(50) COLLATE DATABASE_DEFAULT NOT NULL, PartsLocked BIT NOT NULL, CellsLocked BIT NOT NULL);
INSERT INTO #plan (PlanID, Cust, PartsLocked, CellsLocked)
SELECT w.PlanID, w.CustomerCode,
       CASE WHEN EXISTS (SELECT 1 FROM PC.WoMonths x WHERE x.PlanID = w.PlanID AND x.MonthStart >= @m AND x.[Status] IN ('SENT', 'APPROVED')) THEN 1 ELSE 0 END,
       CASE WHEN EXISTS (SELECT 1 FROM PC.WoMonths x WHERE x.PlanID = w.PlanID AND x.MonthStart = @m AND x.WoSeq = 1 AND x.[Status] IN ('SENT', 'APPROVED')) THEN 1 ELSE 0 END
FROM PC.WoPlans w
WHERE w.OwnerUserID = @new AND w.IsDeleted = 0 AND w.CustomerCode IN (SELECT Cust FROM #edp);
SELECT p.PlanID, p.Cust, p.PartsLocked, p.CellsLocked FROM #plan p ORDER BY p.Cust;

-- ---------------------------------------------------------------- 2b. parts (like AddItem)
INSERT INTO PC.WoItems (PlanID, SortNo, PartID, PartCode, PartA, PartB, PartNo, PartName, PackSize, ImageFileName, Remark, FromMonth)
    OUTPUT 'ITEM', inserted.PlanID, inserted.ItemID INTO PC.Wof95Log (Kind, PlanID, ItemID)
SELECT pl.PlanID,
       ISNULL((SELECT MAX(i.SortNo) FROM PC.WoItems i WHERE i.PlanID = pl.PlanID), 0)
         + ROW_NUMBER() OVER (PARTITION BY pl.PlanID ORDER BY p.PartCode, p.PartID),
       p.PartID,
       LEFT(LTRIM(RTRIM(ISNULL(p.PartCode, ''))), 100), LEFT(LTRIM(RTRIM(ISNULL(p.PartA, N''))), 100), LEFT(LTRIM(RTRIM(ISNULL(p.PartB, N''))), 100),
       LEFT(LTRIM(RTRIM(ISNULL(p.PartNumber, N''))), 100), LEFT(LTRIM(RTRIM(ISNULL(p.[Description], N''))), 200),
       CASE WHEN p.PackSize > 0 THEN p.PackSize END, p.ImageFileName, NULL, @m
FROM #plan pl
JOIN #edp e ON e.Cust = pl.Cust
JOIN Nexus.Parts p ON p.PartID = e.PartID
WHERE pl.PartsLocked = 0
  AND NOT EXISTS (SELECT 1 FROM PC.WoItems i WHERE i.PlanID = pl.PlanID AND i.PartID = p.PartID
                  AND (i.FromMonth IS NULL OR i.FromMonth <= @m) AND (i.ToMonth IS NULL OR i.ToMonth >= @m));
SET @n = @@ROWCOUNT; PRINT N'parts added: ' + CAST(@n AS NVARCHAR(10));

-- ---------------------------------------------------------------- 3. Nov W/O #1 cells (like SyncAuto)
PRINT N'--- 3. CELLS Nov W/O #1 ---';
CREATE TABLE #item (ItemID INT PRIMARY KEY, PartID INT NOT NULL);
INSERT INTO #item (ItemID, PartID)
SELECT i.ItemID, i.PartID FROM PC.WoItems i JOIN #plan pl ON pl.PlanID = i.PlanID
WHERE pl.CellsLocked = 0 AND i.PartID IS NOT NULL AND (i.FromMonth IS NULL OR i.FromMonth <= @m) AND (i.ToMonth IS NULL OR i.ToMonth >= @m);

CREATE TABLE #prod (ItemID INT NOT NULL, RowKey VARCHAR(8) COLLATE DATABASE_DEFAULT NOT NULL, [Day] TINYINT NOT NULL, Qty DECIMAL(18,3) NOT NULL, PRIMARY KEY (ItemID, RowKey, [Day]));
INSERT INTO #prod (ItemID, RowKey, [Day], Qty)
SELECT it.ItemID, x.RowKey, x.[Day], ROUND(SUM(x.Q), 3)
FROM (SELECT d.PT_ID, CAST(DAY(h.PLH_DATE) AS TINYINT) AS [Day],
             CASE WHEN h.SHIFT IN ('D', 'DAY') THEN 'PROD_D' ELSE 'PROD_N' END AS RowKey, ISNULL(d.QTY_ACT, 0) AS Q
      FROM EDP.PlanCards d JOIN EDP.PlanHeaders h ON h.PLH_ID = d.PLH_ID
      WHERE ISNULL(d.IS_DONE, 0) = 1 AND h.PLH_DATE >= @m AND h.PLH_DATE < @next AND h.SHIFT IN ('D', 'DAY', 'N', 'NIGHT')) x
JOIN #item it ON it.PartID = x.PT_ID
GROUP BY it.ItemID, x.RowKey, x.[Day];
DELETE FROM #prod WHERE Qty < 0;   -- CK_WoCells_Qty (Qty >= 0); SyncAuto would fail here
SET @n = @@ROWCOUNT; IF @n > 0 PRINT N'PROD days skipped (negative sum): ' + CAST(@n AS NVARCHAR(10));

MERGE PC.WoCells WITH (HOLDLOCK) AS t
USING #prod AS s ON t.ItemID = s.ItemID AND t.MonthStart = @m AND t.WoSeq = 1 AND t.RowKey = s.RowKey AND t.[Day] = s.[Day]
WHEN MATCHED AND t.IsManual = 0 AND t.Qty <> s.Qty THEN UPDATE SET Qty = s.Qty
WHEN NOT MATCHED BY TARGET THEN INSERT (ItemID, MonthStart, WoSeq, RowKey, [Day], Qty, IsManual) VALUES (s.ItemID, @m, 1, s.RowKey, s.[Day], s.Qty, 0)
OUTPUT 'CELL', ISNULL(inserted.ItemID, deleted.ItemID), @m, 1, ISNULL(inserted.RowKey, deleted.RowKey), ISNULL(inserted.[Day], deleted.[Day]), $action, deleted.Qty, inserted.Qty
INTO PC.Wof95Log (Kind, ItemID, MonthStart, WoSeq, RowKey, [Day], [Action], OldQty, NewQty);
SET @n = @@ROWCOUNT; PRINT N'PROD cells written: ' + CAST(@n AS NVARCHAR(10));

CREATE TABLE #st (ItemID INT NOT NULL, [Day] TINYINT NOT NULL, Qty DECIMAL(18,3) NOT NULL, PRIMARY KEY (ItemID, [Day]));
INSERT INTO #st (ItemID, [Day], Qty)
SELECT it.ItemID, x.[Day], ROUND(x.Q, 3)
FROM (SELECT t.PartID, CAST(DAY(t.TransactionDate) AS TINYINT) AS [Day], SUM(t.Quantity) AS Q
      FROM Nexus.ScanTransactions t
      WHERE t.StockID = @fg AND t.TransactionType = 'IN' AND ISNULL(t.IsCancelled, 0) = 0 AND t.TransactionDate >= @m AND t.TransactionDate < @next
      GROUP BY t.PartID, CAST(DAY(t.TransactionDate) AS TINYINT)) x
JOIN #item it ON it.PartID = x.PartID
WHERE x.Q > 0;

WITH t AS (SELECT * FROM PC.WoCells WITH (HOLDLOCK) WHERE MonthStart = @m AND WoSeq = 1 AND RowKey = 'ST' AND ItemID IN (SELECT ItemID FROM #item))
MERGE t
USING #st AS s ON t.ItemID = s.ItemID AND t.[Day] = s.[Day]
WHEN MATCHED AND t.IsManual = 0 AND t.Qty <> s.Qty THEN UPDATE SET Qty = s.Qty
WHEN NOT MATCHED BY TARGET THEN INSERT (ItemID, MonthStart, WoSeq, RowKey, [Day], Qty, IsManual) VALUES (s.ItemID, @m, 1, 'ST', s.[Day], s.Qty, 0)
WHEN NOT MATCHED BY SOURCE AND t.IsManual = 0 THEN DELETE
OUTPUT 'CELL', ISNULL(inserted.ItemID, deleted.ItemID), @m, 1, 'ST', ISNULL(inserted.[Day], deleted.[Day]), $action, deleted.Qty, inserted.Qty
INTO PC.Wof95Log (Kind, ItemID, MonthStart, WoSeq, RowKey, [Day], [Action], OldQty, NewQty);
SET @n = @@ROWCOUNT; PRINT N'ST cells written / deleted: ' + CAST(@n AS NVARCHAR(10));

UPDATE w SET UpdatedAt = SYSDATETIME() FROM PC.WoPlans w WHERE w.PlanID IN (SELECT PlanID FROM #plan);

-- ---------------------------------------------------------------- summary (this run)
SELECT Kind, RowKey, [Action], COUNT(*) AS [Rows] FROM PC.Wof95Log WHERE LogID > @from
GROUP BY Kind, RowKey, [Action] ORDER BY Kind, RowKey, [Action];
SELECT pl.Cust, pl.PlanID, COUNT(DISTINCT i.ItemID) AS NovParts,
       SUM(CASE WHEN k.RowKey IN ('PROD_D', 'PROD_N') THEN k.Qty END) AS ProdQty, SUM(CASE WHEN k.RowKey = 'ST' THEN k.Qty END) AS StQty
FROM #plan pl
LEFT JOIN PC.WoItems i ON i.PlanID = pl.PlanID AND (i.FromMonth IS NULL OR i.FromMonth <= @m) AND (i.ToMonth IS NULL OR i.ToMonth >= @m)
LEFT JOIN PC.WoCells k ON k.ItemID = i.ItemID AND k.MonthStart = @m AND k.WoSeq = 1
GROUP BY pl.Cust, pl.PlanID ORDER BY pl.Cust;

IF @Commit = 1 BEGIN COMMIT; PRINT N'COMMITTED'; END
ELSE BEGIN ROLLBACK; PRINT N'DRY-RUN: rolled back (set @Commit = 1 to keep)'; END
GO
