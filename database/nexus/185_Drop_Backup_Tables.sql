-- ============================================================================
-- 185_Drop_Backup_Tables.sql : ลบตารางสำรอง Bak_ ที่ยืนยันผลแล้ว (CHR-Nexus only)
--   นนท์ ขอ (2026-12-18): ลบตาราง Bak_ สำรองเก่า 40 ตาราง ("ได้") - งานที่สำรองไว้ (ล้าง Kanban 16 ธ.ค., Model Line 182 / 184) ยืนยันผลแล้ว
--   ทำอะไร: DROP TABLE เฉพาะชื่อที่อยู่ในรายการ @List ด้านล่าง (ชื่อต้องขึ้นต้น Bak_ เท่านั้น ไม่งั้นไม่ลบ) · ตารางที่ไม่มีอยู่ข้ามไป · จด Activity Log 1 แถว
--     ตาราง Bak_ อื่นที่ไม่อยู่ในรายการไม่ถูกแตะ (เช่น Master.Bak_*_20261217 บนฐาน Local ของนนท์ เก็บไว้)
--   ผลที่ตามมา: rollback ของสคริปต์ 182 / 184 และการกู้ Kanban 16 ธ.ค. ใช้ไม่ได้แล้ว (ข้อมูลสำรองหาย) · ถ้าต้องการจริง กู้จาก full backup รายคืนของ .56
--   ใช้ซ้ำ: แก้รายการ @List (schema, table) แล้วรัน · @Commit = 0 = dry-run แสดงรายการและจำนวนแถวที่จะลบ, 1 = ลบจริง · รันได้ทั้งฐานหลักและฐาน Local
--   ย้อนกลับ: 185_Drop_Backup_Tables_rollback.sql (อธิบายวิธีกู้จาก backup - ลบแล้วสร้างคืนจากสคริปต์ไม่ได้)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON;
DECLARE @Commit BIT = 0;

IF DB_NAME() NOT IN (N'CHR-Nexus', N'CHR-NEXUS') BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); RETURN; END

DECLARE @List TABLE (Sch SYSNAME, Tbl SYSNAME);
INSERT @List (Sch, Tbl) VALUES
    (N'Bom', N'Bak_Products_20261216'),
    (N'Bom', N'Bak_Steps_20261216'),
    (N'dbo', N'Bak_ForecastOrderImports_20261215'),
    (N'Kanban', N'Bak_AccClears_20261216'),
    (N'Kanban', N'Bak_CardMoves_20261216'),
    (N'Kanban', N'Bak_Cards_20261216'),
    (N'Kanban', N'Bak_CardStepPcs_20261216'),
    (N'Kanban', N'Bak_FlowSteps_20261216'),
    (N'Kanban', N'Bak_Kanbans_20261216'),
    (N'Kanban', N'Bak_Orders_20261216'),
    (N'Kanban', N'Bak_OrderSteps_20261216'),
    (N'Kanban', N'Bak_PointState_20261216'),
    (N'Kanban', N'Bak_Receipts_20261216'),
    (N'Kanban', N'Bak_Rules_20261216'),
    (N'Kanban', N'Bak_Scans_20261216'),
    (N'Kanban', N'Bak_StationAccounts_20261216'),
    (N'Kanban', N'Bak_StationSessions_20261216'),
    (N'Kanban', N'Bak_StationState_20261216'),
    (N'Kanban', N'Bak_WorkLogs_20261216'),
    (N'Master', N'Bak_LineSideStores_20261216'),
    (N'Master', N'Bak_Machines_20261216'),
    (N'Master', N'Bak_ModelItems_182'),
    (N'Master', N'Bak_ModelItems_184'),
    (N'Master', N'Bak_Molds_20261216'),
    (N'Master', N'Bak_ProductionZones_20261216'),
    (N'Master', N'Bak_SystemPins_184'),
    (N'Master', N'Bak_Workstations_20261216'),
    (N'Master', N'Bak_ZoneAreas_184'),
    (N'Master', N'Bak_ZoneAreas_20261216'),
    (N'Master', N'Bak_ZoneFlowPoints_182'),
    (N'Master', N'Bak_ZoneFlowPoints_184'),
    (N'Master', N'Bak_ZoneFlowPoints_20261216'),
    (N'Master', N'Bak_ZoneFlows_20261216'),
    (N'Master', N'Bak_ZoneMachines_182'),
    (N'Master', N'Bak_ZoneMachines_20261216'),
    (N'Master', N'Bak_ZoneModels_184'),
    (N'Master', N'Bak_ZoneModels_20261216'),
    (N'Master', N'Bak_ZonePoints_184'),
    (N'Master', N'Bak_ZonePoints_20261216'),
    (N'ProductionPlan', N'Bak_ProdOrderKanbans_20261216');

DECLARE @Go TABLE (Name NVARCHAR(300), Rows BIGINT);
INSERT @Go (Name, Rows)
SELECT QUOTENAME(l.Sch) + N'.' + QUOTENAME(l.Tbl), (SELECT SUM(p.rows) FROM sys.partitions p WHERE p.object_id = t.object_id AND p.index_id IN (0, 1))
FROM @List l JOIN sys.tables t ON t.name = l.Tbl AND t.schema_id = SCHEMA_ID(l.Sch)
WHERE l.Tbl LIKE N'Bak[_]%';

SELECT Name AS TableToDrop, Rows FROM @Go ORDER BY Name;
SELECT COUNT(*) AS Tables, ISNULL(SUM(Rows), 0) AS TotalRows FROM @Go;

DECLARE @sql NVARCHAR(MAX) = N'';
SELECT @sql += N'DROP TABLE ' + Name + N';' + CHAR(10) FROM @Go;

BEGIN TRAN;
EXEC sp_executesql @sql;
SELECT COUNT(*) AS BakTablesLeft FROM sys.tables WHERE name LIKE N'Bak[_]%';
INSERT INTO Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate)
SELECT '2124', 'DROP_BACKUP_TABLES', CONCAT(N'DROP BAK_ TABLES: ', COUNT(*), N' TABLES | ', ISNULL(SUM(Rows), 0), N' ROWS (script 185)'), N'185_Drop_Backup_Tables', GETDATE() FROM @Go;
IF @Commit = 1 BEGIN COMMIT; PRINT N'COMMITTED'; END ELSE BEGIN ROLLBACK; PRINT N'DRY-RUN - rolled back, nothing changed'; END
