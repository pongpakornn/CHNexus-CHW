-- 30_seed.sql  the ONLY data the install inserts: one admin user.
--   sqlcmd -S <server> -b -d "CHR-Nexus-CHW" -v DbName="CHR-Nexus-CHW" -v AdminUser="admin" -v AdminPassword="..." -i 30_seed.sql
-- AdminPassword can also come from an environment variable of the same name (sqlcmd reads it), so it stays off the command line.
-- Password is stored plain only until the API has started once and written PasswordHash (PasswordStore.Backfill);
-- then run 40_after_first_start.sql to clear it.
:on error exit
SET NOCOUNT ON;
GO
USE [$(DbName)];
GO
IF DB_NAME() COLLATE Latin1_General_BIN2 NOT LIKE N'CHR-Nexus%' BEGIN RAISERROR(N'Refused: this script only runs in a database named CHR-Nexus*.', 16, 1); END
GO
DECLARE @u varchar(20) = '$(AdminUser)', @p nvarchar(255) = N'$(AdminPassword)';
IF LEN(ISNULL(@u, '')) = 0 OR LEN(ISNULL(@p, N'')) = 0
BEGIN RAISERROR(N'Refused: AdminUser and AdminPassword must not be empty.', 16, 1); RETURN; END
IF @u LIKE '%[^-A-Za-z0-9._]%' COLLATE Latin1_General_BIN2 OR LEN('$(AdminUser)') > 20
BEGIN RAISERROR(N'Refused: AdminUser must be 1-20 characters: letters, digits, . _ -', 16, 1); RETURN; END
IF @p <> CAST(CAST(@p AS varchar(255)) AS nvarchar(255)) OR @p LIKE N'%[^ -~]%' COLLATE Latin1_General_BIN2
BEGIN RAISERROR(N'Refused: AdminPassword must be printable ASCII.', 16, 1); RETURN; END
IF LEN(@p) < 8 OR LEN(@p) > 128 OR @p LIKE N'%''%'
BEGIN RAISERROR(N'Refused: AdminPassword must be 8-128 characters and must not contain a single quote.', 16, 1); RETURN; END
IF EXISTS (SELECT 1 FROM Nexus.Users)
BEGIN RAISERROR(N'Refused: Nexus.Users is not empty. The seed is for a fresh database only.', 16, 1); RETURN; END

-- UserLevel 1 = admin with every right (UserSession.P(): Level 1 returns true), so no Permissions rows are needed.
-- The AFTER INSERT trigger trg_Users_GrantStockView adds the one StoreMaxMin VIEW row itself.
INSERT INTO Nexus.Users (UserID, Password, PasswordHash, FullName, UserLevel, IsMasterAdmin, IsOnline, IsLocked)
VALUES (@u, CAST(@p AS varchar(255)), NULL, N'Administrator', 1, 1, 0, 0);
PRINT N'Seeded admin user (password is plain until the API first starts; then run 40_after_first_start.sql).';
GO
