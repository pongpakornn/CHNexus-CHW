/* ============================================================================
   CHR-Nexus 119: MASTER DATA › DOCUMENT CONTROL (PLAN-production-floor S6)
   Nexus.PartDocuments: per-part production documents (Q-POINT, WI_OP, WI_ABN, SKILL, PACKING)
   New upload of same part + type = new Version, previous row IsActive = 0 (history kept)
   Add-only · re-runnable · CHR-Nexus only (rollback: 119_Part_Documents_rollback.sql)
   ============================================================================ */
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
IF DB_NAME() NOT LIKE N'CHR-Nexus%'
BEGIN
    RAISERROR(N'Run this script on the CHR-Nexus database only.', 16, 1);
    RETURN;
END;
GO

IF OBJECT_ID(N'Nexus.PartDocuments', N'U') IS NULL
    CREATE TABLE Nexus.PartDocuments
    (
        DocID       INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_PartDocuments PRIMARY KEY,
        PartID      INT           NOT NULL CONSTRAINT FK_PartDocuments_Part REFERENCES Nexus.Parts (PartID),
        DocType     NVARCHAR(20)  NOT NULL CONSTRAINT CK_PartDocuments_Type CHECK (DocType IN (N'QPOINT', N'WI_OP', N'WI_ABN', N'SKILL', N'PACKING')),
        FileName    NVARCHAR(260) NOT NULL,
        StoredName  NVARCHAR(100) NOT NULL,
        ContentType NVARCHAR(100) NOT NULL,
        SizeBytes   BIGINT        NOT NULL,
        Version     INT           NOT NULL,
        IsActive    BIT           NOT NULL CONSTRAINT DF_PartDocuments_Active DEFAULT (1),
        UploadedBy  NVARCHAR(50)  NULL,
        UploadedAt  DATETIME      NOT NULL CONSTRAINT DF_PartDocuments_At DEFAULT (GETDATE()),
        CONSTRAINT UX_PartDocuments_Ver UNIQUE (PartID, DocType, Version)
    );
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_PartDocuments_Part' AND object_id = OBJECT_ID(N'Nexus.PartDocuments'))
    CREATE NONCLUSTERED INDEX IX_PartDocuments_Part ON Nexus.PartDocuments (PartID, DocType, IsActive);
GO
DECLARE @n INT = (SELECT COUNT(*) FROM Nexus.PartDocuments);
PRINT N'119 done: Nexus.PartDocuments rows = ' + CAST(@n AS NVARCHAR(20));
GO
