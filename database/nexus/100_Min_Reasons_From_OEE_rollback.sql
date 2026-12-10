-- ============================================================================
-- 100_Min_Reasons_From_OEE_rollback.sql : remove the reasons added by 100_Min_Reasons_From_OEE.sql  (CHR-Nexus only)
--   Deletes only those texts (added by SYSTEM) in those two groups. MIN reports already saved keep their own reason text.
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run on CHR-Nexus only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DELETE x
FROM Nexus.MinReportReasons x
JOIN Nexus.MinReasonGroups g ON g.GroupID = x.GroupID
WHERE x.UpdatedBy = N'SYSTEM'
  AND ((g.GroupName = N'CIMS - Store FG' AND x.ReasonText IN (N'รอชิ้นส่วน / รองาน', N'ชิ้นส่วนประกอบหมด (Bolt / Nut / Rivet / Dust Ring)', N'รอท่อ / ท่อหมด', N'รอพาเลท', N'รอ Kanban', N'รอเปลี่ยนแม่พิมพ์', N'รอเครน', N'รอ Solvent / น้ำ Coolant', N'รอลม / ลมตก', N'ไฟดับ / น้ำไม่ไหล', N'Recheck / Rework งาน'))
    OR (g.GroupName = N'CIMS - Store Material' AND x.ReasonText IN (N'รอเหล็ก / รอ Coil เหล็ก', N'เหล็กไม่ได้ขนาด / ไม่ได้ Spec', N'เหล็กเป็นสนิม / คราบดำ', N'เหล็ก Coil เป็นเส้นรอยลึก', N'หน้า Coil ไม่ได้ขนาด / โค้งเอียง')));
PRINT CONCAT(N'reasons removed: ', @@ROWCOUNT);
GO
SET NOEXEC OFF;
GO
