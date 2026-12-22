-- ============================================================================
-- 188_Log_Simple_Shrink_rollback.sql : กลับ CHR-Nexus เป็น RECOVERY FULL (ย้อนสคริปต์ 188)
--   ใช้เมื่อจะตั้งสำรอง log จริงจัง (ต้องมี full backup ที่ไม่ใช่ COPY_ONLY ก่อน แล้วตั้งสำรอง log เป็นรอบ ไม่งั้น log จะโตอีก)
--   ไฟล์ log ที่ย่อแล้วจะโตเองตามการใช้งาน ไม่ต้องขยายคืน · @Commit = 0 = ดูอย่างเดียว, 1 = เปลี่ยนจริง
-- ============================================================================
SET NOCOUNT ON;
DECLARE @Commit BIT = 0;
IF DB_NAME() NOT IN (N'CHR-Nexus', N'CHR-NEXUS') BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); RETURN; END
SELECT DB_NAME() AS Db, recovery_model_desc AS RecoveryNow FROM sys.databases WHERE name = DB_NAME();
IF @Commit = 0 BEGIN PRINT N'DRY-RUN - nothing changed (would: SET RECOVERY FULL)'; RETURN; END
EXEC (N'ALTER DATABASE [' + DB_NAME() + N'] SET RECOVERY FULL;');
INSERT INTO Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate)
VALUES ('2124', 'DB_LOG_FULL', N'RECOVERY -> FULL (script 188 rollback)', N'188_Log_Simple_Shrink_rollback', GETDATE());
PRINT N'COMMITTED';
