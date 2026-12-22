-- ============================================================================
-- 186_OEE_Into_Nexus_Schema_rollback.sql : ถอนสคริปต์ 186 (ลบตาราง OEE.* ที่ 186 สร้าง + schema OEE ถ้าว่าง) - CHR-Nexus only
--   ลบได้เฉพาะตอนตารางยังไม่มีข้อมูล (ยกเว้น OEE.ColumnMaps ที่ 186 ใส่ไว้) · มีข้อมูลแล้ว = หยุดเอง แสดงตารางที่มีข้อมูล ไม่เปลี่ยนอะไร
--   ไม่แตะ CHR-OEE และ Nexus.OeeAlertSettings · @Commit = 0 = dry-run, 1 = ลบจริง
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
DECLARE @Commit BIT = 0;   -- 0 = dry-run, 1 = drop for real

IF UPPER(DB_NAME()) NOT LIKE N'CHR-NEXUS%'
BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); RETURN; END

DECLARE @t TABLE (Name SYSNAME, N BIGINT);
INSERT INTO @t SELECT t.name, ISNULL((SELECT SUM(p.rows) FROM sys.partitions p WHERE p.object_id = t.object_id AND p.index_id IN (0, 1)), 0)
FROM sys.tables t WHERE t.schema_id = SCHEMA_ID(N'OEE') AND t.name IN (N'ActualHrData', N'BkData', N'HoldData', N'ImageMap', N'JbData', N'JbMap', N'LtData', N'NcData', N'NgData', N'NgMap', N'OpData', N'OpJbData', N'OpMap', N'PartMap', N'ProcessMap', N'ShiftOeeAllData', N'ShiftOeeData', N'StatusData', N'StatusDataTemp', N'StopByDayData', N'StopMap', N'SysClient', N'SysSci', N'SysStatus', N'SysTcp', N'UncData', N'SyncStates', N'Notices', N'ColumnMaps');

-- data rows in any table except ColumnMaps (seed of 186) = stop: the poller already writes here
IF EXISTS (SELECT 1 FROM @t WHERE Name <> N'ColumnMaps' AND N > 0)
BEGIN SELECT * FROM @t WHERE N > 0 ORDER BY Name; RAISERROR(N'OEE tables hold data - copy it out first (history is still in CHR-OEE), nothing was changed', 16, 1); RETURN; END

BEGIN TRAN;
    DECLARE @n SYSNAME, @dropped INT = 0;
    DECLARE c CURSOR LOCAL FAST_FORWARD FOR SELECT Name FROM @t;
    OPEN c; FETCH NEXT FROM c INTO @n;
    WHILE @@FETCH_STATUS = 0
    BEGIN
        EXEC (N'DROP TABLE OEE.' + @n); SET @dropped += 1;   -- names come from the fixed list above
        FETCH NEXT FROM c INTO @n;
    END
    CLOSE c; DEALLOCATE c;
    IF SCHEMA_ID(N'OEE') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sys.objects WHERE schema_id = SCHEMA_ID(N'OEE'))
        EXEC (N'DROP SCHEMA OEE');

    SELECT [tables dropped] = @dropped, [schema OEE left] = CASE WHEN SCHEMA_ID(N'OEE') IS NULL THEN 0 ELSE 1 END,
           [mode] = CASE WHEN @Commit = 1 THEN 'COMMIT' ELSE 'DRY-RUN (rolled back)' END;

IF @Commit = 1 COMMIT; ELSE ROLLBACK;
