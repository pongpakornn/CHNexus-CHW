-- ============================================================================
-- 200_PC_Tp_Routes_rollback.sql : undo 200  (CHR-Nexus only)
--   DROP PC.TpRouteStops + PC.TpRoutes -> เส้นทาง / จุดจอดทั้งหมดหาย
--   ต้องถามนนท์ก่อน และ BACKUP (Bak_TpRoutes_<yyyymmdd>) ก่อนถ้ามีข้อมูลจริง · @Commit = 0 dry-run, 1 = ทำจริง
--   (ไม่ drop schema PC เพราะ PC.* ตารางอื่นใช้อยู่)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
BEGIN TRAN;
IF OBJECT_ID(N'PC.TpRouteStops', N'U') IS NOT NULL
BEGIN PRINT CONCAT(N'stops to drop: ', (SELECT COUNT(*) FROM PC.TpRouteStops)); DROP TABLE PC.TpRouteStops; END
IF OBJECT_ID(N'PC.TpRoutes', N'U') IS NOT NULL
BEGIN PRINT CONCAT(N'routes to drop: ', (SELECT COUNT(*) FROM PC.TpRoutes)); DROP TABLE PC.TpRoutes; END
IF @Commit = 1 BEGIN COMMIT; PRINT N'200 rollback applied'; END
ELSE BEGIN ROLLBACK; PRINT N'200 rollback DRY-RUN - nothing was changed (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
