-- ============================================================================
-- 205_Kanban_Delete_Setup.sql : ลบ Kanban สั่ง Setup ทั้งหมด (CHR-Nexus only)
--   นนท์ ขอ (2026-12-21): ไม่ต้องสร้าง Kanban Setup เองแล้ว · Setup มาจากเครื่องจักรที่เลือกใน BOM (SETUP STD / CHANGE DIE)
--     "ก็ลบออกไปเลยก็ได้ครับ Setup"
--   เปลี่ยนอะไร (ลบข้อมูล - BACKUP ก่อนเสมอ):
--     1) BACKUP: dbo.Bak_Kanban_SetupKanbans_20261221 (แถว Kanban.Kanbans ที่ KanbanType = SETUP)
--               dbo.Bak_Kanban_SetupLinks_20261221   (แถว Kanban.FlowStepKanbans ที่ผูก Kanban Setup ไว้ใน FLOW ของ Kanban หลัก)
--     2) ลบการผูกใน Kanban.FlowStepKanbans (จุดใน FLOW ยังอยู่ แค่ไม่มี Kanban Setup ผูก)
--     3) ลบ Kanban.Kanbans ที่เป็น SETUP (Rules / AccClears ลบตามแบบ cascade)
--     ไม่ลบประเภท SETUP ใน Kanban.KanbanTypes (ระบบซ่อนเองในโค้ด)
--     หยุดทันทีถ้า Kanban Setup ถูกใช้ใน Scans / Orders / Receipts / Bom.Steps (ไม่ลบอะไรเลย)
--   วิธีใช้ซ้ำ: @Commit = 0 -> dry-run (ROLLBACK แสดงจำนวน) · @Commit = 1 = ลบจริง · รันทั้ง .56 และ Local · รันซ้ำได้ (ไม่มีแถวก็ไม่ทำอะไร)
--   Rollback: 205_Kanban_Delete_Setup_rollback.sql (คืนจากตาราง Bak_ ด้วย IDENTITY_INSERT) · ยืนยันแล้วค่อย DROP ตาราง Bak_
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF UPPER(DB_NAME()) <> N'CHR-NEXUS' OR OBJECT_ID(N'Kanban.Kanbans', N'U') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
DECLARE @ids TABLE (KanbanID INT PRIMARY KEY);
INSERT @ids SELECT KanbanID FROM Kanban.Kanbans WHERE KanbanType = N'SETUP';
DECLARE @n INT = (SELECT COUNT(*) FROM @ids); PRINT CONCAT(N'SETUP kanbans: ', @n);

IF EXISTS (SELECT 1 FROM Kanban.Scans s JOIN @ids i ON i.KanbanID = s.KanbanID)
   OR EXISTS (SELECT 1 FROM Kanban.Orders o JOIN @ids i ON i.KanbanID = o.KanbanID)
   OR EXISTS (SELECT 1 FROM Kanban.Receipts r JOIN @ids i ON i.KanbanID = r.KanbanID)
   OR (OBJECT_ID(N'Bom.Steps', N'U') IS NOT NULL AND EXISTS (SELECT 1 FROM Bom.Steps b JOIN @ids i ON i.KanbanID = b.KanbanID))
BEGIN RAISERROR(N'Kanban Setup is used by scans / orders / receipts / BOM steps - nothing was changed', 16, 1); RETURN; END

BEGIN TRAN;
IF OBJECT_ID(N'dbo.Bak_Kanban_SetupKanbans_20261221', N'U') IS NULL
    SELECT k.* INTO dbo.Bak_Kanban_SetupKanbans_20261221 FROM Kanban.Kanbans k JOIN @ids i ON i.KanbanID = k.KanbanID;
ELSE
    INSERT dbo.Bak_Kanban_SetupKanbans_20261221 SELECT k.* FROM Kanban.Kanbans k JOIN @ids i ON i.KanbanID = k.KanbanID
    WHERE NOT EXISTS (SELECT 1 FROM dbo.Bak_Kanban_SetupKanbans_20261221 b WHERE b.KanbanID = k.KanbanID);
PRINT CONCAT(N'backup kanbans: ', @@ROWCOUNT);

IF OBJECT_ID(N'Kanban.FlowStepKanbans', N'U') IS NOT NULL
BEGIN
    IF OBJECT_ID(N'dbo.Bak_Kanban_SetupLinks_20261221', N'U') IS NULL
        SELECT f.* INTO dbo.Bak_Kanban_SetupLinks_20261221 FROM Kanban.FlowStepKanbans f JOIN @ids i ON i.KanbanID = f.SubKanbanID;
    ELSE
        INSERT dbo.Bak_Kanban_SetupLinks_20261221 SELECT f.* FROM Kanban.FlowStepKanbans f JOIN @ids i ON i.KanbanID = f.SubKanbanID
        WHERE NOT EXISTS (SELECT 1 FROM dbo.Bak_Kanban_SetupLinks_20261221 b WHERE b.KanbanID = f.KanbanID AND b.Seq = f.Seq AND b.SubKanbanID = f.SubKanbanID);
    PRINT CONCAT(N'backup flow links: ', @@ROWCOUNT);
    DELETE f FROM Kanban.FlowStepKanbans f JOIN @ids i ON i.KanbanID = f.SubKanbanID;
    PRINT CONCAT(N'flow links deleted: ', @@ROWCOUNT);
END

DELETE k FROM Kanban.Kanbans k JOIN @ids i ON i.KanbanID = k.KanbanID;
PRINT CONCAT(N'SETUP kanbans deleted: ', @@ROWCOUNT);

SELECT (SELECT COUNT(*) FROM Kanban.Kanbans WHERE KanbanType = N'SETUP') AS SetupLeft, (SELECT COUNT(*) FROM Kanban.Kanbans) AS Kanbans;
IF @Commit = 1 BEGIN COMMIT; PRINT N'205 applied'; END
ELSE BEGIN ROLLBACK; PRINT N'205 DRY-RUN - nothing was changed (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
