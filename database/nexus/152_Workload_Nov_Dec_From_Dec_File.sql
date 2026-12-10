/* ============================================================================
   CHR-Nexus 152: WORKLOAD ref of 11/2026 + 12/2026 = file "12.ใบสรุป Work load December 26.xlsx"
   (sheet "9. ManPower Dec 2026", file saved 2026-12-07 13:21; values read with WorkloadExcelService.Read)
     - 11/2026 = column N-1 (final PDT / Direct + actual Production)
     - 12/2026 = column N (Production still blank in the file -> NULL, same as now)
   Only these 22 rows change (other months untouched). Old rows copied first to
   ProductionPlan.WorkloadRef_Bak152. Rollback: 152_Workload_Nov_Dec_From_Dec_File_rollback.sql
   ============================================================================ */
SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET XACT_ABORT ON; SET NOCOUNT ON;
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run this script on the CHR-Nexus database only.', 16, 1); RETURN; END;
IF OBJECT_ID(N'ProductionPlan.WorkloadRef_Bak152') IS NOT NULL BEGIN RAISERROR(N'152 already ran (ProductionPlan.WorkloadRef_Bak152 exists).', 16, 1); RETURN; END;

DECLARE @n TABLE (MonthStart date, RowKey nvarchar(20), Pdt decimal(18,4), Direct decimal(18,6), Production decimal(18,4));
INSERT INTO @n VALUES
        ('2026-11-01',N'TPS',0,0,0),
        ('2026-11-01',N'DELIVERY',0,0,0),
        ('2026-11-01',N'QA',0,0,0),
        ('2026-11-01',N'QC',152498,0,143136),
        ('2026-11-01',N'PRESS1',1190845.33333333,32.9580764294652,1053329),
        ('2026-11-01',N'PRESS2',989921,32.5324235431373,967113),
        ('2026-11-01',N'ASSEMBLY',26300,6.86380303030303,27672),
        ('2026-11-01',N'DIE',0,0,0),
        ('2026-11-01',N'PIPEPART',1310376,28.1980391488508,1183080),
        ('2026-11-01',N'PIPEASSY',419112,41.0670801423704,390412),
        ('2026-11-01',N'PAINTPART',454664,17.369018362963,413116),
        ('2026-12-01',N'TPS',0,0,NULL),
        ('2026-12-01',N'DELIVERY',0,0,NULL),
        ('2026-12-01',N'QA',0,0,NULL),
        ('2026-12-01',N'QC',141794,0,NULL),
        ('2026-12-01',N'PRESS1',1162572.5,32.110864874876,NULL),
        ('2026-12-01',N'PRESS2',985995,35.1557186913726,NULL),
        ('2026-12-01',N'ASSEMBLY',15993,6.6819455667789,NULL),
        ('2026-12-01',N'DIE',0,0,NULL),
        ('2026-12-01',N'PIPEPART',1240712,27.2559002652597,NULL),
        ('2026-12-01',N'PIPEASSY',400839,40.2577187733333,NULL),
        ('2026-12-01',N'PAINTPART',387104,16.4176044814815,NULL);

BEGIN TRAN;
SELECT w.* INTO ProductionPlan.WorkloadRef_Bak152 FROM ProductionPlan.WorkloadRef w JOIN @n n ON n.MonthStart = w.MonthStart AND n.RowKey = w.RowKey;
UPDATE w SET Pdt = n.Pdt, Direct = n.Direct, Production = n.Production,
             FileName = N'12.ใบสรุป Work load December 26.xlsx', FileMonth = '2026-12-01', UpdatedBy = 'SCRIPT152', UpdatedAt = GETDATE()
FROM ProductionPlan.WorkloadRef w JOIN @n n ON n.MonthStart = w.MonthStart AND n.RowKey = w.RowKey;
DECLARE @upd int = @@ROWCOUNT;
COMMIT;
SELECT BackupRows = (SELECT COUNT(*) FROM ProductionPlan.WorkloadRef_Bak152), Updated = @upd;
SELECT CONVERT(char(7), w.MonthStart, 120) M, w.RowKey, b.Pdt OldPdt, w.Pdt NewPdt, b.Direct OldDirect, w.Direct NewDirect, b.Production OldProd, w.Production NewProd
FROM ProductionPlan.WorkloadRef w JOIN ProductionPlan.WorkloadRef_Bak152 b ON b.MonthStart = w.MonthStart AND b.RowKey = w.RowKey ORDER BY w.MonthStart, w.RowKey;
