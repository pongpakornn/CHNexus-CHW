/* ============================================================================
   CHR-Nexus 124: DOCUMENT CONTROL - more than one file per document type
   Nexus.PartDocuments.Seq = file number inside (PartID, DocType): 1, 2, 3 ...
   Each file keeps its own versions (re-import of file N = new Version, old row of file N IsActive = 0)
   Existing rows get Seq = 1 (same as today: one file per type). Add-only · re-runnable
   Rollback: 124_Part_Documents_Seq_rollback.sql
   ============================================================================ */
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
IF DB_NAME() NOT LIKE N'CHR-Nexus%'
BEGIN
    RAISERROR(N'Run this script on the CHR-Nexus database only.', 16, 1);
    RETURN;
END;
GO

IF COL_LENGTH(N'Nexus.PartDocuments', N'Seq') IS NULL
    ALTER TABLE Nexus.PartDocuments ADD Seq INT NOT NULL CONSTRAINT DF_PartDocuments_Seq DEFAULT (1)
        CONSTRAINT CK_PartDocuments_Seq CHECK (Seq BETWEEN 1 AND 50);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_PartDocuments_Seq' AND object_id = OBJECT_ID(N'Nexus.PartDocuments'))
    CREATE NONCLUSTERED INDEX IX_PartDocuments_Seq ON Nexus.PartDocuments (PartID, DocType, Seq, IsActive);
GO
DECLARE @n INT = (SELECT COUNT(*) FROM Nexus.PartDocuments), @s INT = (SELECT COUNT(*) FROM Nexus.PartDocuments WHERE Seq = 1);
PRINT N'124 done: Nexus.PartDocuments rows = ' + CAST(@n AS NVARCHAR(20)) + N' · Seq 1 = ' + CAST(@s AS NVARCHAR(20));
GO
