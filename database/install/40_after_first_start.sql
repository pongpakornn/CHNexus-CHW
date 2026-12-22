-- 40_after_first_start.sql  run ONCE after the API has started and written PasswordHash (PasswordStore.Backfill, Program.cs:138).
--   sqlcmd -S <server> -b -v DbName="CHR-Nexus-CHW" -i 40_after_first_start.sql
-- Fails if any user still has no hash. Then clears the plain Password: login with Password NULL and a hash present
-- verifies the hash (PasswordStore.cs:54). Changing a password later writes the hash only while Password is NULL (PasswordStore.cs:93 and :117, KeepPlain).
:on error exit
SET NOCOUNT ON;
GO
USE [$(DbName)];
GO
IF DB_NAME() COLLATE Latin1_General_BIN2 NOT LIKE N'CHR-Nexus%' BEGIN RAISERROR(N'Refused: this script only runs in a database named CHR-Nexus*.', 16, 1); END
GO
IF EXISTS (SELECT 1 FROM Nexus.Users WHERE PasswordHash IS NULL)
BEGIN RAISERROR(N'Refused: a user still has PasswordHash NULL. Start the API once (wait ~10 s), then run this again.', 16, 1); RETURN; END
UPDATE Nexus.Users SET Password = NULL WHERE PasswordHash IS NOT NULL AND Password IS NOT NULL;
PRINT N'Plain passwords cleared: ' + CAST(@@ROWCOUNT AS nvarchar(10));
GO
