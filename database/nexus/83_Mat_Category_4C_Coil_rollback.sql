-- rollback 83: put back the category and steel form saved in Nexus.Parts_Bak83, then drop the backup
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'Nexus.Parts_Bak83', N'U') IS NULL BEGIN RAISERROR(N'No backup Nexus.Parts_Bak83 - nothing to roll back', 16, 1); SET NOEXEC ON; END
GO
BEGIN TRAN;
    UPDATE p SET Category = b.Category, SteelForm = b.SteelForm FROM Nexus.Parts p JOIN Nexus.Parts_Bak83 b ON b.PartID = p.PartID;
    SELECT Restored = @@ROWCOUNT;
    DROP TABLE Nexus.Parts_Bak83;
COMMIT;
GO
SET NOEXEC OFF;
