-- ============================================================================
-- 121_Employee_Card_Version.sql : employee card version per user (lost card -> CANCEL CARD + REISSUE)  (CHR-Nexus only)
--   Nexus.EmployeeCards: one row per user once a card was cancelled / reissued
--     Version   = version of the card in use (QR "CHR-EMP:<UserID>:<Version>:<sig>"; no row = version 0 = old 2-part QR still valid)
--     RevokedAt = set by CANCEL CARD: that version no longer logs in; the next print issues Version + 1
--   add-only (new table) · Nexus.Permissions not touched · safe to re-run. Rollback: 121_Employee_Card_Version_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%'
BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'Nexus.EmployeeCards', N'U') IS NULL
    CREATE TABLE Nexus.EmployeeCards
    (
        UserID    NVARCHAR(50) NOT NULL CONSTRAINT PK_EmployeeCards PRIMARY KEY,
        Version   INT          NOT NULL CONSTRAINT CK_EmployeeCards_Version CHECK (Version >= 0),
        IssuedBy  NVARCHAR(50) NULL,
        IssuedAt  DATETIME     NOT NULL CONSTRAINT DF_EmployeeCards_Issued DEFAULT (GETDATE()),
        RevokedAt DATETIME     NULL
    );
GO
SELECT N'Nexus.EmployeeCards' AS TableName, COUNT(1) AS Rows FROM Nexus.EmployeeCards;
GO
SET NOEXEC OFF;
GO
