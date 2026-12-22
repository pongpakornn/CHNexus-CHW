/* CHR-Nexus 124 rollback: remove Nexus.PartDocuments.Seq
   WARNING: rows of file 2, 3 ... stay in the table; only file 1 is shown by the old code (IsActive per type) -
   deactivate Seq > 1 rows first if both would be active. Run only on CHR-Nexus. */
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
IF DB_NAME() NOT LIKE N'CHR-Nexus%'
BEGIN
    RAISERROR(N'Run this script on the CHR-Nexus database only.', 16, 1);
    RETURN;
END;
GO
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_PartDocuments_Seq' AND object_id = OBJECT_ID(N'Nexus.PartDocuments'))
    DROP INDEX IX_PartDocuments_Seq ON Nexus.PartDocuments;
GO
IF COL_LENGTH(N'Nexus.PartDocuments', N'Seq') IS NOT NULL
BEGIN
    ALTER TABLE Nexus.PartDocuments DROP CONSTRAINT CK_PartDocuments_Seq;
    ALTER TABLE Nexus.PartDocuments DROP CONSTRAINT DF_PartDocuments_Seq;
    ALTER TABLE Nexus.PartDocuments DROP COLUMN Seq;
END;
GO
PRINT N'124 rollback done';
GO
