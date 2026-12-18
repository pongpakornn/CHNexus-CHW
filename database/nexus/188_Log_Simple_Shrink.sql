-- ============================================================================
-- 188_Log_Simple_Shrink.sql : เปลี่ยน CHR-Nexus เป็น RECOVERY SIMPLE แล้วย่อไฟล์ log (CHR-Nexus only)
--   นนท์ ขอ / อนุมัติ (2026-12-18, "อนุมัติ 1-4"): ไฟล์ log ของ CHR-Nexus โตเรื่อยๆ (17.9 GB, เต็ม 99.8%, รอ LOG_BACKUP ที่ไม่เคยมี)
--     โตประมาณ 9 GB / เดือน บนไดรฟ์ C: ถ้าปล่อยไว้ C: จะเต็มแล้วทั้งระบบบันทึกไม่ได้
--   ทำอะไร: 1) ALTER DATABASE ... SET RECOVERY SIMPLE (SQL ล้าง log เองหลังบันทึก)  2) CHECKPOINT  3) DBCC SHRINKFILE ไฟล์ log ลงเหลือ @TargetMB
--     จด SystemLogs 1 แถว · ข้อมูลในตารางไม่ถูกแตะ · สำรองทั้งฐานรายคืน (COPY_ONLY 20:00) ยังทำงานเหมือนเดิม
--   ผลที่ตามมา: กู้คืนได้ถึงไฟล์สำรองทั้งฐานล่าสุดเท่านั้น (ไม่ได้ถึงรายนาที)
--   ใช้ซ้ำ: รันซ้ำได้ทุกเมื่อที่ log โต (ถ้าเป็น SIMPLE อยู่แล้วจะย่ออย่างเดียว) · @Commit = 0 = แสดงขนาดและสิ่งที่จะทำ, 1 = ทำจริง · รันได้ทั้งฐานหลักและ Local
--     ต้องรันนอก transaction (ALTER DATABASE ทำใน BEGIN TRAN ไม่ได้) · ใช้สิทธิ์ ALTER DATABASE
--   ย้อนกลับ: 188_Log_Simple_Shrink_rollback.sql (กลับเป็น FULL)
-- ============================================================================
SET NOCOUNT ON;
DECLARE @Commit BIT = 0;
DECLARE @TargetMB INT = 1024;

IF DB_NAME() NOT IN (N'CHR-Nexus', N'CHR-NEXUS') BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); RETURN; END

DECLARE @db SYSNAME = DB_NAME(), @log SYSNAME = (SELECT TOP 1 name FROM sys.database_files WHERE type = 1);
DECLARE @model NVARCHAR(60) = (SELECT recovery_model_desc FROM sys.databases WHERE name = @db);
DECLARE @sizeMB INT = (SELECT SUM(size) / 128 FROM sys.database_files WHERE type = 1);
SELECT @db AS Db, @model AS RecoveryBefore, @log AS LogFile, @sizeMB AS LogMBBefore,
       (SELECT CAST(used_log_space_in_percent AS DECIMAL(5,1)) FROM sys.dm_db_log_space_usage) AS UsedPctBefore,
       (SELECT log_reuse_wait_desc FROM sys.databases WHERE name = @db) AS ReuseWait, @TargetMB AS TargetMB;

IF @Commit = 0 BEGIN PRINT N'DRY-RUN - nothing changed (would: SET RECOVERY SIMPLE, CHECKPOINT, SHRINKFILE to ' + CAST(@TargetMB AS NVARCHAR(10)) + N' MB)'; RETURN; END

IF @model <> N'SIMPLE' EXEC (N'ALTER DATABASE ' + N'[' + @db + N'] SET RECOVERY SIMPLE;');
CHECKPOINT;
IF @sizeMB > @TargetMB DBCC SHRINKFILE (@log, @TargetMB) WITH NO_INFOMSGS;

SELECT (SELECT recovery_model_desc FROM sys.databases WHERE name = @db) AS RecoveryAfter,
       (SELECT SUM(size) / 128 FROM sys.database_files WHERE type = 1) AS LogMBAfter;
INSERT INTO Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate)
SELECT '2124', 'DB_LOG_SIMPLE', CONCAT(N'RECOVERY ', @model, N' -> SIMPLE | LOG ', @sizeMB, N' MB -> ', (SELECT SUM(size) / 128 FROM sys.database_files WHERE type = 1), N' MB (script 188)'), N'188_Log_Simple_Shrink', GETDATE();
PRINT N'COMMITTED';
