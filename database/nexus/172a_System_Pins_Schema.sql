-- ============================================================================
-- 172a_System_Pins_Schema.sql : schema-only twin of 172 for NON-CHR databases (CHW / CHR-Nexus-Test)
--   Why: 172 also inserts a sample pin on the CHR CANTEEN building and is locked to DB 'CHR-Nexus'. Other companies must get the
--   EMPTY table only; they place their own pins on the MD LINE - SYSTEM page. This file = the DDL of 172, NO INSERT/UPDATE/MERGE.
--   Same object, constraint and index names as 172 -> run after 172 = no-op; running 172 later adds no pin (table already exists).
--   Needs schema Master. @Commit = 0 -> dry-run (create then ROLLBACK) · set @Commit = 1 and run again to apply.
--   Rollback: 172a_System_Pins_Schema_rollback.sql (refuses if data exists)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR SCHEMA_ID(N'Master') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database with schema Master - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
DECLARE @existed BIT = CASE WHEN OBJECT_ID(N'Master.SystemPins', N'U') IS NULL THEN 0 ELSE 1 END;
BEGIN TRAN;

IF @existed = 0
BEGIN
    CREATE TABLE Master.SystemPins
    (
        PinID       INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_SystemPins PRIMARY KEY,
        SystemKey   NVARCHAR(40)  NOT NULL,
        X           FLOAT         NOT NULL,          -- metres, +X = true west, +Z = true north (model-line/catalog.ts)
        Y           FLOAT         NOT NULL CONSTRAINT DF_SystemPins_Y DEFAULT (0),   -- height
        Z           FLOAT         NOT NULL,
        CreatedBy   NVARCHAR(50)  NULL,
        CreatedDate DATETIME      NOT NULL CONSTRAINT DF_SystemPins_Created DEFAULT (GETDATE()),
        UpdatedBy   NVARCHAR(50)  NULL,
        UpdatedDate DATETIME      NOT NULL CONSTRAINT DF_SystemPins_Updated DEFAULT (GETDATE()),
        CONSTRAINT CK_SystemPins_Key CHECK (LEN(SystemKey) BETWEEN 1 AND 40),
        CONSTRAINT CK_SystemPins_Pos CHECK (X BETWEEN -200 AND 500 AND Z BETWEEN -200 AND 500 AND Y BETWEEN 0 AND 60)
    );
    CREATE INDEX IX_SystemPins_Key ON Master.SystemPins (SystemKey);
END

SELECT @existed AS table_existed_before, (SELECT COUNT(*) FROM Master.SystemPins) AS pins_after;

IF @Commit = 1 BEGIN COMMIT; PRINT N'172a COMMITTED: Master.SystemPins ready (empty structure)'; END
ELSE BEGIN ROLLBACK; PRINT N'172a DRY-RUN - rolled back (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
