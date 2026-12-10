/* ============================================================================
   CHR-Nexus 153: WORKLOAD CURRENT (people on hand) of 12/2026 = "Current (Dec) Update 02/12/26"
   in file "12.ใบสรุป Work load December 26.xlsx", sheet "9. ManPower Dec 2026(N,N+3)".
   11/2026 already matches the file exactly. INSERT only (rows that do not exist yet), safe to re-run.
   Rollback: 153_Workload_Heads_Dec26_rollback.sql
   ============================================================================ */
SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET XACT_ABORT ON; SET NOCOUNT ON;
IF DB_NAME() <> N'CHR-Nexus' BEGIN RAISERROR(N'Run this script on the CHR-Nexus database only.', 16, 1); RETURN; END;
DECLARE @n TABLE (RowKey varchar(20), Direct decimal(9,2), Ind1 decimal(9,2), Ind2 decimal(9,2));
INSERT INTO @n VALUES ('TPS',0,0,10),('DELIVERY',0,2,14),('QA',0,0,6),('QC',0,3,9),('PRESS1',32,1,8),('PRESS2',35,4,8),
                      ('ASSEMBLY',9,0,2),('DIE',0,0,5),('PIPEPART',24,0,4),('PIPEASSY',37,3,3),('PAINTPART',19,1,3);
BEGIN TRAN;
INSERT INTO ProductionPlan.WorkloadHeads (MonthStart, RowKey, Direct, Ind1, Ind2, UpdatedBy, UpdatedAt)
SELECT '2026-12-01', n.RowKey, n.Direct, n.Ind1, n.Ind2, 'SCRIPT153', GETDATE() FROM @n n
WHERE NOT EXISTS (SELECT 1 FROM ProductionPlan.WorkloadHeads h WHERE h.MonthStart = '2026-12-01' AND h.RowKey = n.RowKey);
SELECT Inserted = @@ROWCOUNT;
COMMIT;
SELECT RowKey, Direct, Ind1, Ind2 FROM ProductionPlan.WorkloadHeads WHERE MonthStart = '2026-12-01' ORDER BY RowKey;
