-- rollback 92: back to one W/O per plan-month and no IsManual flag.
--   REFUSES (nothing changed) while any W/O #2+ row exists in PC.WoMonths / PC.WoCells / PC.WoApprovals: delete those W/O in the app first.
--   Manual ST values stay as plain ST cells (the old AUTO would then overwrite them on its days). The ST backfill (section D) is NOT undone.
--   Run the API version without multi W/O BEFORE / together with this script (the new API needs WoSeq + IsManual).
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @multi INT = 0;   -- dynamic SQL: WoSeq may already be gone (re-run)
IF COL_LENGTH(N'PC.WoMonths', N'WoSeq') IS NOT NULL AND COL_LENGTH(N'PC.WoCells', N'WoSeq') IS NOT NULL AND COL_LENGTH(N'PC.WoApprovals', N'WoSeq') IS NOT NULL
    EXEC sys.sp_executesql N'SELECT @x = CASE WHEN EXISTS (SELECT 1 FROM PC.WoMonths WHERE WoSeq > 1) OR EXISTS (SELECT 1 FROM PC.WoCells WHERE WoSeq > 1)
                                           OR EXISTS (SELECT 1 FROM PC.WoApprovals WHERE WoSeq > 1) THEN 1 ELSE 0 END', N'@x INT OUTPUT', @x = @multi OUTPUT;
IF @multi = 1 BEGIN RAISERROR(N'W/O #2+ rows exist - delete them first. Nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @n SYSNAME, @s NVARCHAR(400);
BEGIN TRAN;
IF COL_LENGTH(N'PC.WoMonths', N'WoSeq') IS NOT NULL
BEGIN
    SELECT @n = name FROM sys.foreign_keys WHERE parent_object_id = OBJECT_ID(N'PC.WoApprovals') AND referenced_object_id = OBJECT_ID(N'PC.WoMonths');
    IF @n IS NOT NULL BEGIN SET @s = N'ALTER TABLE PC.WoApprovals DROP CONSTRAINT ' + QUOTENAME(@n); EXEC sys.sp_executesql @s; END
    SET @n = NULL; SELECT @n = name FROM sys.key_constraints WHERE parent_object_id = OBJECT_ID(N'PC.WoApprovals') AND [type] = 'PK';
    IF @n IS NOT NULL BEGIN SET @s = N'ALTER TABLE PC.WoApprovals DROP CONSTRAINT ' + QUOTENAME(@n); EXEC sys.sp_executesql @s; END
    SET @n = NULL; SELECT @n = name FROM sys.key_constraints WHERE parent_object_id = OBJECT_ID(N'PC.WoMonths') AND [type] = 'PK';
    IF @n IS NOT NULL BEGIN SET @s = N'ALTER TABLE PC.WoMonths DROP CONSTRAINT ' + QUOTENAME(@n); EXEC sys.sp_executesql @s; END
    ALTER TABLE PC.WoMonths DROP CONSTRAINT IF EXISTS DF_WoMonths_Seq, CK_WoMonths_Seq;
    ALTER TABLE PC.WoMonths DROP COLUMN WoSeq;
    ALTER TABLE PC.WoMonths ADD CONSTRAINT PK_WoMonths PRIMARY KEY (PlanID, MonthStart);
END
IF COL_LENGTH(N'PC.WoApprovals', N'WoSeq') IS NOT NULL
BEGIN
    ALTER TABLE PC.WoApprovals DROP CONSTRAINT IF EXISTS DF_WoApprovals_Seq, CK_WoApprovals_Seq;
    ALTER TABLE PC.WoApprovals DROP COLUMN WoSeq;
END
IF NOT EXISTS (SELECT 1 FROM sys.key_constraints WHERE parent_object_id = OBJECT_ID(N'PC.WoApprovals') AND [type] = 'PK')
    ALTER TABLE PC.WoApprovals ADD CONSTRAINT PK_WoApprovals PRIMARY KEY (PlanID, MonthStart, StepNo);
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE parent_object_id = OBJECT_ID(N'PC.WoApprovals') AND referenced_object_id = OBJECT_ID(N'PC.WoMonths'))
    ALTER TABLE PC.WoApprovals WITH CHECK ADD CONSTRAINT FK_WoApprovals_Month FOREIGN KEY (PlanID, MonthStart) REFERENCES PC.WoMonths (PlanID, MonthStart);
IF COL_LENGTH(N'PC.WoCells', N'WoSeq') IS NOT NULL
BEGIN
    SET @n = NULL; SELECT @n = name FROM sys.key_constraints WHERE parent_object_id = OBJECT_ID(N'PC.WoCells') AND [type] = 'PK';
    IF @n IS NOT NULL BEGIN SET @s = N'ALTER TABLE PC.WoCells DROP CONSTRAINT ' + QUOTENAME(@n); EXEC sys.sp_executesql @s; END
    ALTER TABLE PC.WoCells DROP CONSTRAINT IF EXISTS DF_WoCells_Seq, CK_WoCells_Seq;
    ALTER TABLE PC.WoCells DROP COLUMN WoSeq;
    ALTER TABLE PC.WoCells ADD CONSTRAINT PK_WoCells PRIMARY KEY (ItemID, MonthStart, RowKey, [Day]);
END
IF COL_LENGTH(N'PC.WoCells', N'IsManual') IS NOT NULL
BEGIN
    ALTER TABLE PC.WoCells DROP CONSTRAINT IF EXISTS DF_WoCells_Manual;
    ALTER TABLE PC.WoCells DROP COLUMN IsManual;
END
COMMIT;
GO
SET NOEXEC OFF;
GO
