-- ============================================================================
-- 198_Kanban_Flow_SubZone.sql : KANBAN FLOW - ผูกแต่ละจุดของ FLOW กับ SUB ZONE / จุดบนผัง Model Line (CHR-Nexus only)
--   นนท์ ขอ: ตอน Preview Kanban บน Model Line ให้แสดงเฉพาะจุดที่ตั้งไว้ใน FLOW (ลำดับ 1, 2, 3 ...) เลือก SUB ZONE ได้
--     และถ้าชื่อจุด (เช่น STORE-WIP) ตรงกับหลายจุดบนผัง ให้เลือกได้ว่าจะใช้จุดไหน
--   เปลี่ยนอะไร: เพิ่ม 2 คอลัมน์ใน Kanban.FlowSteps (ว่างได้ = Kanban เดิมไม่เปลี่ยน)
--     SubZone  NVARCHAR(100) NULL = ชื่อ SUB ZONE ของ ZONE นั้น (Master.ZoneAreas.Name)
--     MapPoint NVARCHAR(150) NULL = จุดที่เลือก รูปแบบ "ZONE/POINT NAME" (Master.ZonePoints) · NULL = ผูกตามชื่ออัตโนมัติ
--     ไม่แก้ / ไม่ลบข้อมูลเดิม · API ทำงานได้ทั้งก่อนและหลังรันสคริปต์นี้
--   วิธีใช้ซ้ำ: รันกับ CHR-Nexus ได้ทุกเครื่อง (.56 และ local) รันซ้ำได้
--     @Commit = 0 -> dry-run (ทำแล้ว ROLLBACK แสดงจำนวน) · ตั้ง @Commit = 1 แล้วรันอีกครั้ง = ทำจริง
--   Rollback: 198_Kanban_Flow_SubZone_rollback.sql (ลบ 2 คอลัมน์ - ค่าที่เลือกไว้จะหาย, FLOW เดิมไม่กระทบ)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF UPPER(DB_NAME()) NOT LIKE N'CHR-NEXUS%' OR OBJECT_ID(N'Kanban.FlowSteps', N'U') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database (Kanban.FlowSteps must exist) - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
BEGIN TRAN;

IF COL_LENGTH(N'Kanban.FlowSteps', N'SubZone') IS NULL ALTER TABLE Kanban.FlowSteps ADD SubZone NVARCHAR(100) NULL;
IF COL_LENGTH(N'Kanban.FlowSteps', N'MapPoint') IS NULL ALTER TABLE Kanban.FlowSteps ADD MapPoint NVARCHAR(150) NULL;

SELECT COUNT(*) AS FlowSteps, SUM(CASE WHEN COL_LENGTH(N'Kanban.FlowSteps', N'SubZone') IS NOT NULL THEN 1 ELSE 0 END) AS HasSubZone FROM Kanban.FlowSteps;
IF @Commit = 1 BEGIN COMMIT; PRINT N'198 applied'; END
ELSE BEGIN ROLLBACK; PRINT N'198 DRY-RUN - nothing was changed (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
