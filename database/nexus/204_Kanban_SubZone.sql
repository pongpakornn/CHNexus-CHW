-- ============================================================================
-- 204_Kanban_SubZone.sql : SUB ZONE ในฟอร์ม Kanban ย่อย (CHR-Nexus only)
--   นนท์ ขอ: Kanban ย่อย (สั่งผลิต / สั่งเบิก) เลือก SUB ZONE ของ ZONE ได้ (SUB ZONE จาก Master Data > Model Line)
--   เปลี่ยนอะไร (เพิ่มอย่างเดียว ไม่แก้ / ไม่ลบข้อมูลเดิม):
--     เพิ่มคอลัมน์ Kanban.Kanbans.SubZone NVARCHAR(100) NULL (NULL = ทั้ง ZONE)
--     API ทำงานได้ทั้งก่อนและหลังรันสคริปต์นี้ (ก่อนรัน = ไม่บันทึก SUB ZONE)
--   วิธีใช้ซ้ำ: รันกับ CHR-Nexus ได้ทุกเครื่อง (.56 และ local) รันซ้ำได้
--     @Commit = 0 -> dry-run (ทำแล้ว ROLLBACK แสดงจำนวน) · ตั้ง @Commit = 1 แล้วรันอีกครั้ง = ทำจริง
--   Rollback: 204_Kanban_SubZone_rollback.sql (ลบคอลัมน์ = SUB ZONE ที่เลือกไว้หาย)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF UPPER(DB_NAME()) NOT LIKE N'CHR-NEXUS%' OR OBJECT_ID(N'Kanban.Kanbans', N'U') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database (Kanban.Kanbans must exist) - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
BEGIN TRAN;

IF COL_LENGTH(N'Kanban.Kanbans', N'SubZone') IS NULL
    ALTER TABLE Kanban.Kanbans ADD SubZone NVARCHAR(100) NULL;

SELECT CASE WHEN COL_LENGTH(N'Kanban.Kanbans', N'SubZone') IS NULL THEN 0 ELSE 1 END AS SubZoneColumn,
       (SELECT COUNT(1) FROM Kanban.Kanbans) AS Kanbans;
IF @Commit = 1 BEGIN COMMIT; PRINT N'204 applied'; END
ELSE BEGIN ROLLBACK; PRINT N'204 DRY-RUN - nothing was changed (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
