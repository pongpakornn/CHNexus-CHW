-- 150_Wip_Kind_Images_Format_rollback.sql : undo 150 from its backup tables (CHR-Nexus only). Image FILES are not moved back:
--   if the STORE-SUB image folder was already deleted, restore it from STORE-WIP (names in the backup tables) before running this.
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID('Nexus.Bak_Wip2_PartImg_20261209') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus after 150 - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
BEGIN TRAN;
    IF OBJECT_ID(N'Bom.CK_Bom_Steps_WKind', N'C') IS NOT NULL ALTER TABLE Bom.Steps DROP CONSTRAINT CK_Bom_Steps_WKind;
    IF OBJECT_ID(N'Kanban.CK_Kanbans_WithdrawKind', N'C') IS NOT NULL ALTER TABLE Kanban.Kanbans DROP CONSTRAINT CK_Kanbans_WithdrawKind;
    UPDATE Bom.Steps SET WithdrawKind = 'SUB' WHERE WithdrawKind = 'WIP';
    UPDATE Kanban.Kanbans SET WithdrawKind = 'SUB' WHERE WithdrawKind = 'WIP';
    ALTER TABLE Bom.Steps WITH CHECK ADD CONSTRAINT CK_Bom_Steps_WKind CHECK (WithdrawKind IN ('MAT', 'COMPONENT', 'SUB', 'FG'));
    ALTER TABLE Kanban.Kanbans WITH CHECK ADD CONSTRAINT CK_Kanbans_WithdrawKind CHECK (WithdrawKind IN ('MAT', 'COMPONENT', 'SUB', 'FG'));
    UPDATE Nexus.BarcodeFormats SET FormatName = 'StoreSUB' WHERE FormatName = 'StoreWIP';
    UPDATE p SET ImageFileName = b.ImageFileName FROM Nexus.Parts p JOIN Nexus.Bak_Wip2_PartImg_20261209 b ON b.PartID = p.PartID;
    UPDATE w SET ImageFileName = b.ImageFileName FROM PC.WoItems w JOIN Nexus.Bak_Wip2_WoImg_20261209 b ON b.ItemID = w.ItemID;
    DELETE FROM Nexus.SystemLogs WHERE ActionType = 'STOCK_RENAME' AND Reference = 'SUB>WIP (150)';
COMMIT;
GO
SET NOEXEC OFF;
GO
