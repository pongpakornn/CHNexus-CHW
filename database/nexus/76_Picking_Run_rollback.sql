-- rollback 76: drop the PICKING running-number table (every stock's counter is lost;
--               the picking dialog then refuses to print until 76_Picking_Run.sql is run again)
IF DB_NAME() NOT LIKE N'CHR-Nexus%'
BEGIN
    RAISERROR(N'Run this script on a CHR-Nexus database only.', 16, 1);
    RETURN;
END;
GO
IF OBJECT_ID(N'Nexus.PickingRun', N'U') IS NOT NULL DROP TABLE Nexus.PickingRun;
GO
