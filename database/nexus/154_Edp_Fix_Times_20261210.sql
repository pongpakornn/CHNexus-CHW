-- ============================================================================
-- 154_Edp_Fix_Times_20261210.sql : repair EDP card times of 2026-12-10 DAY (rounds 1-3)  (CHR-Nexus only)
--   Drag-swaps shifted cards across rounds, so START/OUT overlapped or ended before they started.
--   R1/R2 recomputed from the data at run time, same layout as other days (R3 keeps START, only OUT = START + 217):
--     each round starts at the daily template anchor (R1 08:25 / R2 12:15 / R3 16:00), cards in current START order,
--     length = HG x 3.25 (HG_ACT when MARKED, else HG_PLAN; HG 0 keeps its current length), OUT = START + 217 min.
--   Only TIME_START / TIME_END change (plan, parts, qty, actuals, MARK, ROUND_ID untouched).
--   Old values saved in EDP.PlanCards_Bak154 (first value kept). @Commit = 0 -> dry-run. Safe to re-run.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON;
GO
IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID(N'EDP.PlanCards', N'U') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit bit = 0;
BEGIN TRAN;
IF OBJECT_ID(N'EDP.PlanCards_Bak154', N'U') IS NULL
    CREATE TABLE EDP.PlanCards_Bak154 (PLD_ID INT NOT NULL PRIMARY KEY, TIME_START VARCHAR(50) NULL, TIME_END VARCHAR(50) NULL, ROUND_ID INT NULL, SavedAt DATETIME NOT NULL DEFAULT GETDATE());

DECLARE @f TABLE (PLD_ID INT PRIMARY KEY, R INT, SEQ INT, OldStart VARCHAR(50), OldEnd VARCHAR(50), NewStart VARCHAR(11), NewEnd VARCHAR(11));
WITH C AS (
  SELECT D.PLD_ID, D.ROUND_ID, D.TIME_START, D.TIME_END,
         sb = (CAST(LEFT(D.TIME_START,2) AS INT)*60 + CAST(SUBSTRING(D.TIME_START,4,2) AS INT) + 1440 - 480) % 1440 + 480,
         curLen = ((CAST(SUBSTRING(D.TIME_START,7,2) AS INT)*60 + CAST(SUBSTRING(D.TIME_START,10,2) AS INT))
                 - (CAST(LEFT(D.TIME_START,2) AS INT)*60 + CAST(SUBSTRING(D.TIME_START,4,2) AS INT)) + 1440) % 1440,
         hg = CASE WHEN D.IS_DONE = 1 AND D.HG_ACT IS NOT NULL THEN D.HG_ACT ELSE ISNULL(D.HG_PLAN,0) END
  FROM EDP.PlanCards D JOIN EDP.PlanHeaders H ON H.PLH_ID = D.PLH_ID
  WHERE H.PLH_DATE = '20261210' AND H.SHIFT = 'DAY' AND D.ROUND_ID IN (1,2,3)),
A AS (SELECT ROUND_ID, anchor = MIN((CAST(LEFT(TIME_START,2) AS INT)*60 + CAST(SUBSTRING(TIME_START,4,2) AS INT) + 1440 - 480) % 1440 + 480)
      FROM EDP.PlanTemplateCards WHERE TPL_ID = (SELECT TOP 1 TPL_ID FROM EDP.PlanTemplates WHERE IS_DAILY = 1) GROUP BY ROUND_ID),
L AS (SELECT C.*, A.anchor, lenX = CASE WHEN C.hg > 0 THEN C.hg * 3.25 ELSE C.curLen END,
             seq = ROW_NUMBER() OVER (PARTITION BY C.ROUND_ID ORDER BY C.sb, C.PLD_ID) FROM C JOIN A ON A.ROUND_ID = C.ROUND_ID),
S AS (SELECT L.*, cumEnd = SUM(lenX) OVER (PARTITION BY ROUND_ID ORDER BY seq ROWS UNBOUNDED PRECEDING) FROM L),
N AS (SELECT S.*, nsb = CAST(anchor + FLOOR(cumEnd - lenX) AS INT), nse = CAST(anchor + FLOOR(cumEnd) AS INT) FROM S)
INSERT INTO @f
SELECT PLD_ID, ROUND_ID, seq, TIME_START, TIME_END,
       CONCAT(FORMAT(DATEADD(MINUTE, nsb % 1440, 0),'HH:mm'),'-',FORMAT(DATEADD(MINUTE, nse % 1440, 0),'HH:mm')),
       CONCAT(FORMAT(DATEADD(MINUTE, (nsb+217) % 1440, 0),'HH:mm'),'-',FORMAT(DATEADD(MINUTE, (nse+217) % 1440, 0),'HH:mm'))
FROM N;

-- R3 was laid out by the planner (its own template overlaps included) and only lost OUT values: keep START, OUT = START + 217
UPDATE @f SET NewStart = OldStart,
       NewEnd = CONCAT(FORMAT(DATEADD(MINUTE, (DATEDIFF(MINUTE, 0, CAST(LEFT(OldStart,5) AS TIME)) + 217) % 1440, 0),'HH:mm'),'-',
                       FORMAT(DATEADD(MINUTE, (DATEDIFF(MINUTE, 0, CAST(SUBSTRING(OldStart,7,5) AS TIME)) + 217) % 1440, 0),'HH:mm'))
WHERE R = 3;

INSERT INTO EDP.PlanCards_Bak154 (PLD_ID, TIME_START, TIME_END, ROUND_ID)
SELECT f.PLD_ID, f.OldStart, f.OldEnd, f.R FROM @f f
WHERE (f.OldStart <> f.NewStart OR f.OldEnd <> f.NewEnd) AND NOT EXISTS (SELECT 1 FROM EDP.PlanCards_Bak154 b WHERE b.PLD_ID = f.PLD_ID);
DECLARE @backed int = @@ROWCOUNT;

UPDATE D SET TIME_START = f.NewStart, TIME_END = f.NewEnd
FROM EDP.PlanCards D JOIN @f f ON f.PLD_ID = D.PLD_ID WHERE f.OldStart <> f.NewStart OR f.OldEnd <> f.NewEnd;
DECLARE @changed int = @@ROWCOUNT;

IF @changed > 0 AND OBJECT_ID(N'Nexus.SystemLogs', N'U') IS NOT NULL
    INSERT INTO Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate) VALUES ('2124', N'EDP_FIX_TIMES', CONCAT(N'2026-12-10 DAY R1-R3: recomputed times of ', @changed, N' cards'), N'154_Edp_Fix_Times_20261210', GETDATE());

SELECT @backed AS BackedUp, @changed AS Changed, (SELECT COUNT(*) FROM @f) AS Cards;
SELECT R, SEQ, PLD_ID, OldStart, NewStart, OldEnd AS OldOut, NewEnd AS NewOut FROM @f ORDER BY R, SEQ;

IF @Commit = 1 COMMIT; ELSE ROLLBACK;
PRINT CASE WHEN @Commit = 1 THEN N'COMMITTED' ELSE N'DRY-RUN rolled back' END;
GO
SET NOEXEC OFF;
GO
