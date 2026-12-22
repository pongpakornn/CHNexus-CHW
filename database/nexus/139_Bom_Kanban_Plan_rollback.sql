-- ============================================================================
-- 139_Bom_Kanban_Plan_rollback.sql : removes only what script 139 added (CHR-Nexus only)
--   Refuses (nothing changed) while PRODUCTION ORDERs or BOM-made Kanbans exist - they hold live Kanban cards.
--   Safe to re-run (drops only what exists).
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%'
BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @n INT = 0;
IF OBJECT_ID(N'ProductionPlan.ProdOrders', N'U') IS NOT NULL SELECT @n += COUNT(1) FROM ProductionPlan.ProdOrders;
IF COL_LENGTH(N'Kanban.Kanbans', N'BomID') IS NOT NULL SELECT @n += COUNT(1) FROM Kanban.Kanbans WHERE BomID IS NOT NULL;
IF @n > 0
BEGIN RAISERROR(N'Production orders / BOM-made Kanbans exist - cancel and remove them first. Nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'ProductionPlan.ProdOrderKanbans', N'U') IS NOT NULL DROP TABLE ProductionPlan.ProdOrderKanbans;
IF OBJECT_ID(N'ProductionPlan.ProdOrders', N'U') IS NOT NULL DROP TABLE ProductionPlan.ProdOrders;
GO
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Kanbans_Bom' AND object_id = OBJECT_ID(N'Kanban.Kanbans')) DROP INDEX IX_Kanbans_Bom ON Kanban.Kanbans;
IF COL_LENGTH(N'Kanban.Kanbans', N'BomID') IS NOT NULL
BEGIN
    IF OBJECT_ID(N'Kanban.FK_Kanbans_Bom') IS NOT NULL ALTER TABLE Kanban.Kanbans DROP CONSTRAINT FK_Kanbans_Bom;
    ALTER TABLE Kanban.Kanbans DROP COLUMN BomID;
END
GO
IF COL_LENGTH(N'Master.Workstations', N'NextZoneID') IS NOT NULL
BEGIN
    IF OBJECT_ID(N'Master.FK_Workstations_NextZone') IS NOT NULL ALTER TABLE Master.Workstations DROP CONSTRAINT FK_Workstations_NextZone;
    ALTER TABLE Master.Workstations DROP COLUMN NextZoneID;
END
GO
IF COL_LENGTH(N'Bom.Products', N'FinalID') IS NOT NULL
BEGIN
    IF OBJECT_ID(N'Bom.FK_Bom_Products_Final') IS NOT NULL ALTER TABLE Bom.Products DROP CONSTRAINT FK_Bom_Products_Final;
    ALTER TABLE Bom.Products DROP COLUMN FinalID;
END
IF COL_LENGTH(N'Bom.Products', N'PerBox') IS NOT NULL
BEGIN
    IF OBJECT_ID(N'Bom.CK_Bom_Products_PerBox') IS NOT NULL ALTER TABLE Bom.Products DROP CONSTRAINT CK_Bom_Products_PerBox;
    ALTER TABLE Bom.Products DROP COLUMN PerBox;
END
GO
IF COL_LENGTH(N'Bom.Steps', N'StationID') IS NOT NULL
BEGIN IF OBJECT_ID(N'Bom.FK_Bom_Steps_Station') IS NOT NULL ALTER TABLE Bom.Steps DROP CONSTRAINT FK_Bom_Steps_Station; ALTER TABLE Bom.Steps DROP COLUMN StationID; END
IF COL_LENGTH(N'Bom.Steps', N'ZoneID') IS NOT NULL
BEGIN IF OBJECT_ID(N'Bom.FK_Bom_Steps_Zone') IS NOT NULL ALTER TABLE Bom.Steps DROP CONSTRAINT FK_Bom_Steps_Zone; ALTER TABLE Bom.Steps DROP COLUMN ZoneID; END
IF COL_LENGTH(N'Bom.Steps', N'MachineType') IS NOT NULL ALTER TABLE Bom.Steps DROP COLUMN MachineType;
IF COL_LENGTH(N'Bom.Steps', N'QtyMode') IS NOT NULL
BEGIN IF OBJECT_ID(N'Bom.CK_Bom_Steps_QtyMode') IS NOT NULL ALTER TABLE Bom.Steps DROP CONSTRAINT CK_Bom_Steps_QtyMode; ALTER TABLE Bom.Steps DROP COLUMN QtyMode; END
IF COL_LENGTH(N'Bom.Steps', N'Qty') IS NOT NULL ALTER TABLE Bom.Steps DROP COLUMN Qty;
IF COL_LENGTH(N'Bom.Steps', N'CoilNo') IS NOT NULL ALTER TABLE Bom.Steps DROP COLUMN CoilNo;
IF COL_LENGTH(N'Bom.Steps', N'MotherCoil') IS NOT NULL ALTER TABLE Bom.Steps DROP COLUMN MotherCoil;
IF COL_LENGTH(N'Bom.Steps', N'ItemPartID') IS NOT NULL
BEGIN IF OBJECT_ID(N'Bom.FK_Bom_Steps_ItemPart') IS NOT NULL ALTER TABLE Bom.Steps DROP CONSTRAINT FK_Bom_Steps_ItemPart; ALTER TABLE Bom.Steps DROP COLUMN ItemPartID; END
IF COL_LENGTH(N'Bom.Steps', N'WithdrawKind') IS NOT NULL
BEGIN IF OBJECT_ID(N'Bom.CK_Bom_Steps_WKind') IS NOT NULL ALTER TABLE Bom.Steps DROP CONSTRAINT CK_Bom_Steps_WKind; ALTER TABLE Bom.Steps DROP COLUMN WithdrawKind; END
GO
PRINT N'139 rolled back';
GO
SET NOEXEC OFF;
GO
