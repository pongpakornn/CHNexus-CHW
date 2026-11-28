/* ============================================================================
   CHR-Nexus 76: EXPORT QR > PICKING running number (per stock, per year)
   ----------------------------------------------------------------------------
   Nexus.PickingRun : last running number handed out for one stock in one year.
                      The API reserves numbers here (atomic MERGE), so every PC and
                      browser shares a single sequence instead of the old per-browser
                      localStorage counter - and a new year starts again at 1.
   StockID 0        = ALL STOCKS (the picking dialog opened without a stock)
   Rights           = none (any signed-in user printing picking cards)
   New table only - re-runnable - CHR-Nexus and its -Test copies
   rollback: 76_Picking_Run_rollback.sql
   ============================================================================ */
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
IF DB_NAME() NOT LIKE N'CHR-Nexus%'
BEGIN
    RAISERROR(N'Run this script on a CHR-Nexus database only.', 16, 1);
    RETURN;
END;
IF SCHEMA_ID(N'Nexus') IS NULL EXEC (N'CREATE SCHEMA Nexus AUTHORIZATION dbo');
GO

IF OBJECT_ID(N'Nexus.PickingRun', N'U') IS NULL
    CREATE TABLE Nexus.PickingRun
    (
        StockID     INT          NOT NULL,   -- 0 = ALL STOCKS
        RunYear     SMALLINT     NOT NULL,   -- calendar year of the SQL Server clock, e.g. 2026
        LastNo      INT          NOT NULL CONSTRAINT DF_PickingRun_LastNo  DEFAULT (0),
        UpdatedBy   NVARCHAR(50) NULL,
        UpdatedDate DATETIME     NOT NULL CONSTRAINT DF_PickingRun_Updated DEFAULT (GETDATE()),
        CONSTRAINT PK_PickingRun PRIMARY KEY (StockID, RunYear)
    );
GO

/* Cards printed before this script used a per-browser counter, so their numbers may
   already be in use. Seed the first year of a stock above the highest number printed
   by hand, for example stock 3 carrying on from A0420:

   MERGE Nexus.PickingRun WITH (HOLDLOCK) AS t
   USING (SELECT 3 AS StockID, 2026 AS RunYear) AS s ON t.StockID = s.StockID AND t.RunYear = s.RunYear
   WHEN MATCHED THEN UPDATE SET LastNo = 420, UpdatedBy = N'SEED', UpdatedDate = GETDATE()
   WHEN NOT MATCHED THEN INSERT (StockID, RunYear, LastNo, UpdatedBy) VALUES (s.StockID, s.RunYear, 420, N'SEED');
*/
