-- 177_Delete_Zone_Store_rollback.sql : คืน ZONE "STORE" ที่ลบด้วย 177 จาก Master.Bak_*_177_20261216 (@Commit = 0 = dry-run, 1 = คืนจริง · มีรหัสหรือ ID นี้อยู่แล้ว = ไม่ทำอะไร)
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
DECLARE @Commit BIT = 0, @z INT;
IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID(N'Master.Bak_ProductionZones_177_20261216') IS NULL BEGIN RAISERROR(N'Run on CHR-Nexus after 177 - nothing was changed', 16, 1); RETURN; END
BEGIN TRAN;
SET IDENTITY_INSERT Master.ProductionZones ON;
INSERT INTO Master.ProductionZones (ZoneID, ZoneCode, ZoneName, Division, SortNo, StoreID, Status, CreatedBy, CreatedDate, UpdatedBy, UpdatedDate)
SELECT ZoneID, ZoneCode, ZoneName, Division, SortNo, StoreID, Status, CreatedBy, CreatedDate, UpdatedBy, UpdatedDate FROM Master.Bak_ProductionZones_177_20261216 b
WHERE NOT EXISTS (SELECT 1 FROM Master.ProductionZones z WHERE z.ZoneCode = b.ZoneCode OR z.ZoneID = b.ZoneID);
SET @z = @@ROWCOUNT;
SET IDENTITY_INSERT Master.ProductionZones OFF;
IF @z = 1
    INSERT INTO Master.ZoneModels (ZoneID, Revision, CreatedBy, CreatedDate, UpdatedBy, UpdatedDate)
    SELECT ZoneID, Revision, CreatedBy, CreatedDate, UpdatedBy, UpdatedDate FROM Master.Bak_ZoneModels_177_20261216;
SELECT @z AS Restored, @Commit AS Committed;
IF @Commit = 1 COMMIT; ELSE ROLLBACK;
