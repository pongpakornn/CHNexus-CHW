-- 173_Delete_Wrong_Zone_rollback.sql : คืน ZONE + MODEL + กรอบที่ลบด้วย 173 จาก Master.Bak_*_20261216 (@Commit = 0 = dry-run, 1 = คืนจริง · รหัสที่มีอยู่แล้ว = ไม่ทำอะไร)
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
DECLARE @Commit BIT = 0;
IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID(N'Master.Bak_ProductionZones_20261216') IS NULL BEGIN RAISERROR(N'Run on CHR-Nexus after 173 - nothing was changed', 16, 1); RETURN; END
BEGIN TRAN;
DECLARE @z INT, @a INT;
SET IDENTITY_INSERT Master.ProductionZones ON;
INSERT INTO Master.ProductionZones (ZoneID, ZoneCode, ZoneName, Division, SortNo, StoreID, Status, CreatedBy, CreatedDate, UpdatedBy, UpdatedDate)
SELECT ZoneID, ZoneCode, ZoneName, Division, SortNo, StoreID, Status, CreatedBy, CreatedDate, UpdatedBy, UpdatedDate FROM Master.Bak_ProductionZones_20261216 b
WHERE NOT EXISTS (SELECT 1 FROM Master.ProductionZones z WHERE z.ZoneCode = b.ZoneCode OR z.ZoneID = b.ZoneID);
SET @z = @@ROWCOUNT;
SET IDENTITY_INSERT Master.ProductionZones OFF;
IF @z = 0 BEGIN ROLLBACK; SELECT Restored = 0, Areas = 0, Committed = 0; RETURN; END
INSERT INTO Master.ZoneModels (ZoneID, Revision, CreatedBy, CreatedDate, UpdatedBy, UpdatedDate)
SELECT ZoneID, Revision, CreatedBy, CreatedDate, UpdatedBy, UpdatedDate FROM Master.Bak_ZoneModels_20261216;
INSERT INTO Master.ZoneAreas (ZoneID, StationID, X0, X1, Z0, Z1, SortNo, CreatedBy, CreatedDate, UpdatedBy, UpdatedDate)
SELECT ZoneID, StationID, X0, X1, Z0, Z1, SortNo, CreatedBy, CreatedDate, UpdatedBy, UpdatedDate FROM Master.Bak_ZoneAreas_20261216;
SET @a = @@ROWCOUNT;
SELECT Restored = @z, Areas = @a, Committed = @Commit;
IF @Commit = 1 COMMIT; ELSE ROLLBACK;
