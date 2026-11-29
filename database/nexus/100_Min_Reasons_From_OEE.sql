-- ============================================================================
-- 100_Min_Reasons_From_OEE.sql : more MIN REASONS from the OEE downtime list  (CHR-Nexus only)
--   นนท์ 2026-11-30: from OEE.xlsx (DOWN TIME) take only the "waiting for / stuck on" items close to the existing reasons;
--   other downtime topics (machine faults, set up, quality defects...) are left for later.
--   CIMS - Store FG        : waiting for parts / pallet / crane / die change / Kanban / utilities, parts used up, rework
--   CIMS - Store Material  : waiting for steel / coil and steel not usable (size / spec, rust, deep marks, coil edge)
--   Adds rows only (after the existing ones, same group); a text already in the group is skipped. Old reports unchanged.
--   Safe to re-run. Rollback: 100_Min_Reasons_From_OEE_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF DB_NAME() <> N'CHR-Nexus' OR COL_LENGTH(N'Nexus.MinReportReasons', N'GroupID') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus after 68_Min_Reason_Groups.sql - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @r TABLE (Grp NVARCHAR(60) NOT NULL, Seq INT NOT NULL, ReasonText NVARCHAR(60) NOT NULL);
INSERT INTO @r (Grp, Seq, ReasonText) VALUES
(N'CIMS - Store FG', 1, N'รอชิ้นส่วน / รองาน'),
(N'CIMS - Store FG', 2, N'ชิ้นส่วนประกอบหมด (Bolt / Nut / Rivet / Dust Ring)'),
(N'CIMS - Store FG', 3, N'รอท่อ / ท่อหมด'),
(N'CIMS - Store FG', 4, N'รอพาเลท'),
(N'CIMS - Store FG', 5, N'รอ Kanban'),
(N'CIMS - Store FG', 6, N'รอเปลี่ยนแม่พิมพ์'),
(N'CIMS - Store FG', 7, N'รอเครน'),
(N'CIMS - Store FG', 8, N'รอ Solvent / น้ำ Coolant'),
(N'CIMS - Store FG', 9, N'รอลม / ลมตก'),
(N'CIMS - Store FG', 10, N'ไฟดับ / น้ำไม่ไหล'),
(N'CIMS - Store FG', 11, N'Recheck / Rework งาน'),
(N'CIMS - Store Material', 1, N'รอเหล็ก / รอ Coil เหล็ก'),
(N'CIMS - Store Material', 2, N'เหล็กไม่ได้ขนาด / ไม่ได้ Spec'),
(N'CIMS - Store Material', 3, N'เหล็กเป็นสนิม / คราบดำ'),
(N'CIMS - Store Material', 4, N'เหล็ก Coil เป็นเส้นรอยลึก'),
(N'CIMS - Store Material', 5, N'หน้า Coil ไม่ได้ขนาด / โค้งเอียง');

BEGIN TRAN;
INSERT INTO Nexus.MinReportReasons (ReasonText, SortNo, UpdatedBy, UpdatedDate, GroupID)
SELECT r.ReasonText,
       ISNULL((SELECT MAX(x.SortNo) FROM Nexus.MinReportReasons x WHERE x.GroupID = g.GroupID), 0) + r.Seq,
       N'SYSTEM', GETDATE(), g.GroupID
FROM @r r
JOIN Nexus.MinReasonGroups g ON g.GroupName = r.Grp
WHERE NOT EXISTS (SELECT 1 FROM Nexus.MinReportReasons x WHERE x.GroupID = g.GroupID AND x.ReasonText = r.ReasonText);
PRINT CONCAT(N'reasons added: ', @@ROWCOUNT);
COMMIT;
GO
SET NOEXEC OFF;
GO
