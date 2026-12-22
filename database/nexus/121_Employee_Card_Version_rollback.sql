-- ============================================================================
-- 121_Employee_Card_Version_rollback.sql : undo 121 (CHR-Nexus only)
--   drops Nexus.EmployeeCards: every cancelled card becomes valid again and reissued (v1+) cards stop working
--   (the API then only accepts the old 2-part QR) - reprint those users' cards after a rollback.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%'
BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'Nexus.EmployeeCards', N'U') IS NOT NULL DROP TABLE Nexus.EmployeeCards;
GO
SET NOEXEC OFF;
GO
