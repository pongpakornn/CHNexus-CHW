-- 115_Wof_Oraphan_Dec_Plans_rollback.sql : undo only what script 115 created (reads PC.Wof115Log). CHR-Nexus only.
--   Items with cells typed by users are kept and listed; plans are closed (IsDeleted = 1) only when empty and without W/O months.
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID(N'PC.Wof115Log', N'U') IS NULL BEGIN RAISERROR(N'CHR-Nexus with PC.Wof115Log only - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
BEGIN TRAN;
SELECT N'KEPT (has data)' AS [Status], i.PlanID, i.ItemID FROM PC.WoItems i JOIN PC.Wof115Log l ON l.Kind = 'ITEM' AND l.ItemID = i.ItemID
WHERE EXISTS (SELECT 1 FROM PC.WoCells c WHERE c.ItemID = i.ItemID);
DELETE i FROM PC.WoItems i JOIN PC.Wof115Log l ON l.Kind = 'ITEM' AND l.ItemID = i.ItemID
WHERE NOT EXISTS (SELECT 1 FROM PC.WoCells c WHERE c.ItemID = i.ItemID);
PRINT N'items removed: ' + CAST(@@ROWCOUNT AS NVARCHAR(10));
UPDATE p SET IsDeleted = 1, UpdatedAt = SYSDATETIME() FROM PC.WoPlans p JOIN PC.Wof115Log l ON l.Kind = 'PLAN' AND l.PlanID = p.PlanID
WHERE NOT EXISTS (SELECT 1 FROM PC.WoItems i WHERE i.PlanID = p.PlanID) AND NOT EXISTS (SELECT 1 FROM PC.WoMonths w WHERE w.PlanID = p.PlanID);
PRINT N'plans closed (IsDeleted = 1): ' + CAST(@@ROWCOUNT AS NVARCHAR(10));
DELETE s FROM Nexus.UserSettings s JOIN PC.Wof115Log l ON l.Kind = 'SETTING' AND l.UserID = s.UserID WHERE s.SettingKey = 'WOF_AUTO';
PRINT N'AUTO setting removed: ' + CAST(@@ROWCOUNT AS NVARCHAR(10));
COMMIT;
GO
