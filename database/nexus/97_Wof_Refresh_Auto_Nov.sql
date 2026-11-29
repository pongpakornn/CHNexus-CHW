-- ============================================================================
-- 97_Wof_Refresh_Auto_Nov.sql : refresh AUTO rows of WORK ORDER FOLLOW for 2026-11, W/O #1  (CHR-Nexus only)
--   นนท์ 2026-11-29: Stock showed only 21 cells because FG scans are recorded on FG's own part rows.
--   ST    = daily scan IN of STORE-FG, matched to the plan part by PartID OR the same Product Code (as the app now does)
--   PROD_D / PROD_N = SUM(QTY_ACT) of marked EDP cards (IS_DONE = 1) by PLH_DATE and SHIFT DAY/D, NIGHT/N
--   Never touches IsManual = 1 cells, DEL or other rows; skips W/Os that are SENT / APPROVED. Non-manual ST cells with no scan any more are removed.
--   @Commit = 0 -> dry-run (prints counts, rolls back). Safe to re-run.
-- Rollback: none needed for DRAFT data (these rows are AUTO figures; turning AUTO on rebuilds them the same way).
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'PC.WoCells', N'IsManual') IS NULL BEGIN RAISERROR(N'Run 92_Wof_Stock_Manual_MultiWo.sql first - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
DECLARE @m DATE = '2026-11-01', @fg INT = (SELECT TOP (1) StockID FROM Nexus.Stocks WHERE StockCode = N'STORE-FG');

-- items of active plans visible in the month, whose W/O #1 is still editable
SELECT i.ItemID, i.PartID INTO #it
FROM PC.WoItems i JOIN PC.WoPlans p ON p.PlanID = i.PlanID AND p.IsDeleted = 0 AND p.OwnerUserID = '01734'   -- RAMPAI plans (asked by นนท์)
WHERE i.PartID IS NOT NULL AND (i.FromMonth IS NULL OR i.FromMonth <= @m) AND (i.ToMonth IS NULL OR i.ToMonth >= @m)
  AND NOT EXISTS (SELECT 1 FROM PC.WoMonths w WHERE w.PlanID = i.PlanID AND w.MonthStart = @m AND w.WoSeq = 1 AND w.[Status] IN ('SENT', 'APPROVED'));

-- source figures per item / row / day
SELECT x.ItemID, CASE WHEN h.SHIFT IN ('D', 'DAY') THEN 'PROD_D' ELSE 'PROD_N' END AS RowKey, DAY(h.PLH_DATE) AS [Day], SUM(ISNULL(d.QTY_ACT, 0)) AS Qty
INTO #src
FROM #it x JOIN EDP.PlanCards d ON d.PT_ID = x.PartID JOIN EDP.PlanHeaders h ON h.PLH_ID = d.PLH_ID
WHERE ISNULL(d.IS_DONE, 0) = 1 AND h.PLH_DATE >= @m AND h.PLH_DATE < DATEADD(MONTH, 1, @m) AND h.SHIFT IN ('D', 'N', 'DAY', 'NIGHT')
GROUP BY x.ItemID, CASE WHEN h.SHIFT IN ('D', 'DAY') THEN 'PROD_D' ELSE 'PROD_N' END, DAY(h.PLH_DATE)
HAVING SUM(ISNULL(d.QTY_ACT, 0)) > 0;

INSERT INTO #src (ItemID, RowKey, [Day], Qty)
SELECT x.ItemID, 'ST', DAY(t.TransactionDate), SUM(t.Quantity)
FROM #it x JOIN Nexus.Parts pp ON pp.PartID = x.PartID
JOIN Nexus.Parts sp ON sp.PartID = pp.PartID OR (sp.PartCode = pp.PartCode AND NULLIF(LTRIM(RTRIM(pp.PartCode)), '') IS NOT NULL AND pp.PartCode <> '-')
JOIN Nexus.ScanTransactions t WITH (NOLOCK) ON t.PartID = sp.PartID AND t.StockID = @fg
WHERE t.TransactionType = 'IN' AND ISNULL(t.IsCancelled, 0) = 0 AND t.TransactionDate >= @m AND t.TransactionDate < DATEADD(MONTH, 1, @m)
GROUP BY x.ItemID, DAY(t.TransactionDate)
HAVING SUM(t.Quantity) > 0;

SELECT N'BEFORE' AS [Step], k.RowKey, COUNT(*) AS Cells, SUM(k.Qty) AS Qty
FROM PC.WoCells k JOIN #it x ON x.ItemID = k.ItemID WHERE k.MonthStart = @m AND k.WoSeq = 1 AND k.RowKey IN ('PROD_D', 'PROD_N', 'ST') GROUP BY k.RowKey;

BEGIN TRAN;
DECLARE @act TABLE (Act NVARCHAR(10), RowKey VARCHAR(8));
MERGE PC.WoCells AS k
USING #src AS s ON k.ItemID = s.ItemID AND k.MonthStart = @m AND k.WoSeq = 1 AND k.RowKey = s.RowKey AND k.[Day] = s.[Day]
WHEN MATCHED AND k.IsManual = 0 AND k.Qty <> s.Qty THEN UPDATE SET Qty = s.Qty
WHEN NOT MATCHED BY TARGET THEN INSERT (ItemID, MonthStart, WoSeq, RowKey, [Day], Qty, IsManual) VALUES (s.ItemID, @m, 1, s.RowKey, s.[Day], s.Qty, 0)
OUTPUT $action, ISNULL(inserted.RowKey, deleted.RowKey) INTO @act;

-- stale AUTO stock: non-manual ST cells whose day has no FG scan any more
DELETE k OUTPUT N'DELETE', deleted.RowKey INTO @act
FROM PC.WoCells k JOIN #it x ON x.ItemID = k.ItemID
WHERE k.MonthStart = @m AND k.WoSeq = 1 AND k.RowKey = 'ST' AND k.IsManual = 0
  AND NOT EXISTS (SELECT 1 FROM #src s WHERE s.ItemID = k.ItemID AND s.RowKey = 'ST' AND s.[Day] = k.[Day]);

SELECT N'CHANGES' AS [Step], Act, RowKey, COUNT(*) AS Cells FROM @act GROUP BY Act, RowKey ORDER BY RowKey, Act;
SELECT N'AFTER' AS [Step], k.RowKey, COUNT(*) AS Cells, SUM(k.Qty) AS Qty
FROM PC.WoCells k JOIN #it x ON x.ItemID = k.ItemID WHERE k.MonthStart = @m AND k.WoSeq = 1 AND k.RowKey IN ('PROD_D', 'PROD_N', 'ST') GROUP BY k.RowKey;

IF @Commit = 1 BEGIN COMMIT; PRINT N'COMMITTED'; END ELSE BEGIN ROLLBACK; PRINT N'DRY-RUN: rolled back (set @Commit = 1 to keep)'; END
DROP TABLE #src; DROP TABLE #it;
GO
SET NOEXEC OFF;
