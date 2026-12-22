-- ============================================================================
-- 203_Kanban_Main.sql : KANBAN หลัก (MAIN) + ผูก KANBAN ย่อยในแต่ละขั้นของ FLOW (CHR-Nexus only)
--   นนท์ ขอ: Kanban ที่ทำอยู่ตอนนี้ (สั่งเบิก KBB / สั่ง Setup KBS / สั่งผลิต KBPI) เป็น Kanban "ย่อย" ไม่ต้อง SET FLOW
--     Kanban "หลัก" = เลือก WIP หรือ FG -> CUSTOMER -> PART แล้ว SET FLOW (ZONE / จุดบน Model Line) โดย 1 ขั้นผูก Kanban ย่อยได้หลายใบ
--     รหัส Kanban หลัก = KB-<CUSTOMER>-00001 (เลขว่างที่น้อยที่สุด)
--   เปลี่ยนอะไร (เพิ่มอย่างเดียว ไม่แก้ / ไม่ลบข้อมูลเดิม):
--     1) แถวใหม่ใน Kanban.KanbanTypes : MAIN = N'Kanban หลัก' (SortOrder 0, IsActive 1) ถ้ายังไม่มี
--     2) ตารางใหม่ Kanban.FlowStepKanbans (KanbanID = Kanban หลัก, Seq = ลำดับขั้นใน FLOW, SubKanbanID = Kanban ย่อยที่ผูก)
--        KanbanID ลบแล้ว cascade (ลบ Kanban หลักได้) · SubKanbanID ไม่ cascade (Kanban ย่อยที่ถูกใช้อยู่ลบไม่ได้)
--     API ทำงานได้ทั้งก่อนและหลังรันสคริปต์นี้ (ก่อนรัน = ไม่มี Kanban หลัก)
--   วิธีใช้ซ้ำ: รันกับ CHR-Nexus ได้ทุกเครื่อง (.56 และ local) รันซ้ำได้
--     @Commit = 0 -> dry-run (ทำแล้ว ROLLBACK แสดงจำนวน) · ตั้ง @Commit = 1 แล้วรันอีกครั้ง = ทำจริง
--   Rollback: 203_Kanban_Main_rollback.sql (ลบตาราง FlowStepKanbans = การผูกที่ตั้งไว้หาย · ลบประเภท MAIN เมื่อไม่มี Kanban ใช้)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF UPPER(DB_NAME()) NOT LIKE N'CHR-NEXUS%' OR OBJECT_ID(N'Kanban.Kanbans', N'U') IS NULL OR OBJECT_ID(N'Kanban.KanbanTypes', N'U') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database (script 117 Kanban.KanbanTypes must exist) - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
BEGIN TRAN;

INSERT Kanban.KanbanTypes (Code, NameTh, SortOrder, IsActive)
SELECT N'MAIN', N'Kanban หลัก', 0, 1
WHERE NOT EXISTS (SELECT 1 FROM Kanban.KanbanTypes WHERE Code = N'MAIN');
PRINT CONCAT(N'KanbanTypes MAIN inserted: ', @@ROWCOUNT);

IF OBJECT_ID(N'Kanban.FlowStepKanbans', N'U') IS NULL
    CREATE TABLE Kanban.FlowStepKanbans
    (
        KanbanID    INT          NOT NULL CONSTRAINT FK_FlowStepKanbans_Main REFERENCES Kanban.Kanbans (KanbanID) ON DELETE CASCADE,
        Seq         INT          NOT NULL,
        SubKanbanID INT          NOT NULL CONSTRAINT FK_FlowStepKanbans_Sub REFERENCES Kanban.Kanbans (KanbanID),
        CreatedBy   NVARCHAR(50) NULL,
        CreatedDate DATETIME2    NOT NULL CONSTRAINT DF_FlowStepKanbans_Created DEFAULT (SYSDATETIME()),
        CONSTRAINT PK_FlowStepKanbans PRIMARY KEY (KanbanID, Seq, SubKanbanID)
    );

SELECT (SELECT COUNT(1) FROM Kanban.KanbanTypes WHERE Code = N'MAIN') AS MainType,
       (SELECT COUNT(1) FROM Kanban.Kanbans) AS Kanbans,
       (SELECT COUNT(1) FROM Kanban.FlowStepKanbans) AS FlowStepKanbans;
IF @Commit = 1 BEGIN COMMIT; PRINT N'203 applied'; END
ELSE BEGIN ROLLBACK; PRINT N'203 DRY-RUN - nothing was changed (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
