-- ============================================================================
-- rollback 95: undo ONLY what 95_Wof_Rampai_Nov_Plans.sql logged in PC.Wof95Log, then drop PC.Wof95Log.  (CHR-Nexus only, DELETES DATA)
--   CELL on parts that existed before 95: restored to the value before 95 (first log row) only while the cell still holds what 95 wrote
--        (last log row) and IsManual = 0 and Nov W/O #1 is not SENT/APPROVED; otherwise kept and counted as "skipped".
--   ITEM / PLAN created by 95: hard deleted with their cells (and, for plans, W/O months / approvals / editors).
--        REFUSES (nothing changed) when users added data there after 95 (cells not written by 95, extra parts, W/O rows,
--        approvals, editors, or a SENT/APPROVED month on a plan holding a 95 part), unless @Force = 1 (deletes that data too).
--   OWNER: plan goes back to OldOwner (2124) while it is still owned by 01734, active, and 2124 has no other active plan of that customer.
-- DRY-RUN: default @Commit = 0 -> prints counts, then ROLLBACK. Set @Commit = 1 to keep.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'PC.Wof95Log', N'U') IS NULL BEGIN RAISERROR(N'PC.Wof95Log not found - 95 was not committed or is already rolled back. Nothing to do', 10, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;      -- 0 = dry-run (ROLLBACK), 1 = keep
DECLARE @Force  BIT = 0;      -- 1 = also delete user data found on 95 parts / plans
DECLARE @new NVARCHAR(50) = N'01734', @n INT, @blk INT;
BEGIN TRAN;

CREATE TABLE #p (PlanID INT PRIMARY KEY);   -- plans created by 95
INSERT INTO #p SELECT DISTINCT l.PlanID FROM PC.Wof95Log l JOIN PC.WoPlans w ON w.PlanID = l.PlanID WHERE l.Kind = 'PLAN';
CREATE TABLE #i (ItemID INT PRIMARY KEY);   -- items to delete = created by 95 + every item of a 95 plan
INSERT INTO #i SELECT l.ItemID FROM PC.Wof95Log l JOIN PC.WoItems i ON i.ItemID = l.ItemID WHERE l.Kind = 'ITEM'
UNION SELECT i.ItemID FROM PC.WoItems i JOIN #p ON #p.PlanID = i.PlanID;

-- ---------------------------------------------------------------- user data check
PRINT N'--- USER DATA ON 95 PARTS / PLANS (must be 0 unless @Force = 1) ---';
SELECT
  (SELECT COUNT(*) FROM PC.WoCells k JOIN #i ON #i.ItemID = k.ItemID
    WHERE NOT EXISTS (SELECT 1 FROM PC.Wof95Log l WHERE l.Kind = 'CELL' AND l.ItemID = k.ItemID AND l.MonthStart = k.MonthStart AND l.WoSeq = k.WoSeq AND l.RowKey = k.RowKey AND l.[Day] = k.[Day])) AS CellsNotBy95,
  (SELECT COUNT(*) FROM PC.WoItems i JOIN #p ON #p.PlanID = i.PlanID WHERE NOT EXISTS (SELECT 1 FROM PC.Wof95Log l WHERE l.Kind = 'ITEM' AND l.ItemID = i.ItemID)) AS PartsNotBy95,
  (SELECT COUNT(*) FROM PC.WoMonths x JOIN #p ON #p.PlanID = x.PlanID) AS WoMonths,
  (SELECT COUNT(*) FROM PC.WoApprovals x JOIN #p ON #p.PlanID = x.PlanID) AS WoApprovals,
  (SELECT COUNT(*) FROM PC.WoEditors x JOIN #p ON #p.PlanID = x.PlanID) AS WoEditors,
  (SELECT COUNT(*) FROM PC.WoMonths x WHERE x.[Status] IN ('SENT', 'APPROVED')
     AND x.PlanID IN (SELECT i.PlanID FROM PC.WoItems i JOIN #i ON #i.ItemID = i.ItemID)) AS SentApprovedMonths;
SELECT @blk =
    (SELECT COUNT(*) FROM PC.WoCells k JOIN #i ON #i.ItemID = k.ItemID
      WHERE NOT EXISTS (SELECT 1 FROM PC.Wof95Log l WHERE l.Kind = 'CELL' AND l.ItemID = k.ItemID AND l.MonthStart = k.MonthStart AND l.WoSeq = k.WoSeq AND l.RowKey = k.RowKey AND l.[Day] = k.[Day]))
  + (SELECT COUNT(*) FROM PC.WoItems i JOIN #p ON #p.PlanID = i.PlanID WHERE NOT EXISTS (SELECT 1 FROM PC.Wof95Log l WHERE l.Kind = 'ITEM' AND l.ItemID = i.ItemID))
  + (SELECT COUNT(*) FROM PC.WoMonths x JOIN #p ON #p.PlanID = x.PlanID)
  + (SELECT COUNT(*) FROM PC.WoApprovals x JOIN #p ON #p.PlanID = x.PlanID)
  + (SELECT COUNT(*) FROM PC.WoEditors x JOIN #p ON #p.PlanID = x.PlanID)
  + (SELECT COUNT(*) FROM PC.WoMonths x WHERE x.[Status] IN ('SENT', 'APPROVED') AND x.PlanID IN (SELECT i.PlanID FROM PC.WoItems i JOIN #i ON #i.ItemID = i.ItemID));
IF @blk > 0 AND @Force = 0
    THROW 50010, N'Users added data on 95 parts / plans (see counts) - nothing was changed. Set @Force = 1 to delete it too', 1;

-- ---------------------------------------------------------------- 1. cells on parts that existed before 95
PRINT N'--- 1. RESTORE CELLS ---';
CREATE TABLE #c (ItemID INT NOT NULL, MonthStart DATE NOT NULL, WoSeq TINYINT NOT NULL, RowKey VARCHAR(8) COLLATE DATABASE_DEFAULT NOT NULL, [Day] TINYINT NOT NULL,
                 OldQty DECIMAL(18,3) NULL, LastQty DECIMAL(18,3) NULL, Ok BIT NOT NULL DEFAULT 0, PRIMARY KEY (ItemID, MonthStart, WoSeq, RowKey, [Day]));
;WITH r AS (SELECT l.*, ROW_NUMBER() OVER (PARTITION BY l.ItemID, l.MonthStart, l.WoSeq, l.RowKey, l.[Day] ORDER BY l.LogID) AS a,
                        ROW_NUMBER() OVER (PARTITION BY l.ItemID, l.MonthStart, l.WoSeq, l.RowKey, l.[Day] ORDER BY l.LogID DESC) AS z
            FROM PC.Wof95Log l WHERE l.Kind = 'CELL' AND l.ItemID NOT IN (SELECT ItemID FROM #i))
INSERT INTO #c (ItemID, MonthStart, WoSeq, RowKey, [Day], OldQty, LastQty) SELECT f.ItemID, f.MonthStart, f.WoSeq, f.RowKey, f.[Day], f.OldQty, e.NewQty
FROM r f JOIN r e ON e.ItemID = f.ItemID AND e.MonthStart = f.MonthStart AND e.WoSeq = f.WoSeq AND e.RowKey = f.RowKey AND e.[Day] = f.[Day] AND e.z = 1
WHERE f.a = 1;

-- restorable = cell still as 95 left it, not manual, W/O not SENT/APPROVED
UPDATE c SET Ok = 1 FROM #c c
WHERE EXISTS (SELECT 1 FROM PC.WoItems i WHERE i.ItemID = c.ItemID)
  AND ((c.LastQty IS NULL AND NOT EXISTS (SELECT 1 FROM PC.WoCells k WHERE k.ItemID = c.ItemID AND k.MonthStart = c.MonthStart AND k.WoSeq = c.WoSeq AND k.RowKey = c.RowKey AND k.[Day] = c.[Day]))
    OR EXISTS (SELECT 1 FROM PC.WoCells k WHERE k.ItemID = c.ItemID AND k.MonthStart = c.MonthStart AND k.WoSeq = c.WoSeq AND k.RowKey = c.RowKey AND k.[Day] = c.[Day] AND k.Qty = c.LastQty AND k.IsManual = 0))
  AND NOT EXISTS (SELECT 1 FROM PC.WoItems i JOIN PC.WoMonths x ON x.PlanID = i.PlanID
                  WHERE i.ItemID = c.ItemID AND x.MonthStart = c.MonthStart AND x.WoSeq = c.WoSeq AND x.[Status] IN ('SENT', 'APPROVED'));
SELECT COUNT(*) AS CellsSkipped_ChangedAfter95 FROM #c WHERE Ok = 0;

DELETE k FROM PC.WoCells k JOIN #c c ON c.ItemID = k.ItemID AND c.MonthStart = k.MonthStart AND c.WoSeq = k.WoSeq AND c.RowKey = k.RowKey AND c.[Day] = k.[Day]
WHERE c.Ok = 1 AND c.OldQty IS NULL;
SET @n = @@ROWCOUNT; PRINT N'cells deleted (did not exist before 95): ' + CAST(@n AS NVARCHAR(10));
UPDATE k SET Qty = c.OldQty FROM PC.WoCells k JOIN #c c ON c.ItemID = k.ItemID AND c.MonthStart = k.MonthStart AND c.WoSeq = k.WoSeq AND c.RowKey = k.RowKey AND c.[Day] = k.[Day]
WHERE c.Ok = 1 AND c.OldQty IS NOT NULL;
SET @n = @@ROWCOUNT; PRINT N'cells restored to old qty: ' + CAST(@n AS NVARCHAR(10));
INSERT INTO PC.WoCells (ItemID, MonthStart, WoSeq, RowKey, [Day], Qty, IsManual)
SELECT c.ItemID, c.MonthStart, c.WoSeq, c.RowKey, c.[Day], c.OldQty, 0 FROM #c c
WHERE c.Ok = 1 AND c.OldQty IS NOT NULL AND c.LastQty IS NULL;
SET @n = @@ROWCOUNT; PRINT N'cells re-inserted (deleted by 95): ' + CAST(@n AS NVARCHAR(10));

-- ---------------------------------------------------------------- 2. parts / plans created by 95
PRINT N'--- 2. DELETE 95 PARTS / PLANS ---';
DELETE k FROM PC.WoCells k JOIN #i ON #i.ItemID = k.ItemID;
SET @n = @@ROWCOUNT; PRINT N'cells deleted (on 95 parts): ' + CAST(@n AS NVARCHAR(10));
DELETE x FROM PC.WoApprovals x JOIN #p ON #p.PlanID = x.PlanID;
DELETE x FROM PC.WoMonths x JOIN #p ON #p.PlanID = x.PlanID;
DELETE x FROM PC.WoEditors x JOIN #p ON #p.PlanID = x.PlanID;
DELETE i FROM PC.WoItems i JOIN #i ON #i.ItemID = i.ItemID;
SET @n = @@ROWCOUNT; PRINT N'parts deleted: ' + CAST(@n AS NVARCHAR(10));
DELETE w FROM PC.WoPlans w JOIN #p ON #p.PlanID = w.PlanID;
SET @n = @@ROWCOUNT; PRINT N'plans deleted: ' + CAST(@n AS NVARCHAR(10));

-- ---------------------------------------------------------------- 3. owner back
PRINT N'--- 3. OWNER BACK ---';
UPDATE w SET OwnerUserID = l.OldOwner, UpdatedAt = SYSDATETIME()
FROM PC.WoPlans w JOIN PC.Wof95Log l ON l.Kind = 'OWNER' AND l.PlanID = w.PlanID
WHERE w.OwnerUserID = @new AND w.IsDeleted = 0
  AND NOT EXISTS (SELECT 1 FROM PC.WoPlans o WHERE o.OwnerUserID = l.OldOwner AND o.CustomerCode = w.CustomerCode AND o.IsDeleted = 0);
SET @n = @@ROWCOUNT; PRINT N'plans given back: ' + CAST(@n AS NVARCHAR(10));
SELECT COUNT(*) AS OwnerSkipped FROM PC.Wof95Log l
WHERE l.Kind = 'OWNER' AND NOT EXISTS (SELECT 1 FROM PC.WoPlans w WHERE w.PlanID = l.PlanID AND w.OwnerUserID = l.OldOwner);

DROP TABLE PC.Wof95Log;
PRINT N'PC.Wof95Log dropped';

IF @Commit = 1 BEGIN COMMIT; PRINT N'COMMITTED'; END
ELSE BEGIN ROLLBACK; PRINT N'DRY-RUN: rolled back (set @Commit = 1 to keep)'; END
GO
