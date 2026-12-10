/* CHR-Nexus 119 rollback: drops Nexus.PartDocuments (only if empty, to protect uploaded history) */
IF DB_NAME() NOT LIKE N'CHR-Nexus%'
BEGIN
    RAISERROR(N'Run this script on the CHR-Nexus database only.', 16, 1);
    RETURN;
END;
GO
IF OBJECT_ID(N'Nexus.PartDocuments', N'U') IS NOT NULL
BEGIN
    IF EXISTS (SELECT 1 FROM Nexus.PartDocuments)
        RAISERROR(N'Nexus.PartDocuments has rows - not dropped. Back up / delete rows first.', 16, 1);
    ELSE
        DROP TABLE Nexus.PartDocuments;
END;
GO
