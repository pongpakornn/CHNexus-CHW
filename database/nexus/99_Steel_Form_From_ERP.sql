-- ============================================================================
-- 99_Steel_Form_From_ERP.sql : steel type of STORE-MAT / PANTA parts = product group of ERP .10  (CHR-Nexus only)
--   นนท์ 2026-11-30. Source = ERP .10 dbo.SD05PDDS.FPDCOLOR (product group) read with SELECT only (copied 2026-11-30):
--     COIL -> M (COIL) · SLIT -> S (SLIT) · SHEET -> C (SHEET)
--   Other ERP groups (SCARP, CHAI / CHA / CHV / CHW, blank) are NOT changed (no matching steel type).
--   Changes 97 of 653 parts (categories 4C / 4L): 74 COIL->SLIT, 12 SHEET->SLIT, 8 SLIT->COIL, 1 COIL->SHEET, 1 SHEET->COIL (4C) · 1 COIL->SLIT (4L)
--   A row is changed only if it still has the value seen on 2026-11-30 (OldForm), so later hand edits are kept.
--   Old values saved in Nexus.Parts_Bak99. @Commit = 0 -> dry-run (prints counts, rolls back). Safe to re-run.
-- Rollback: 99_Steel_Form_From_ERP_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON;
GO
IF DB_NAME() <> N'CHR-Nexus' OR COL_LENGTH(N'Nexus.Parts', N'SteelForm') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus after 77_Steel_Form.sql - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit bit = 0;
DECLARE @f TABLE (PartID INT PRIMARY KEY, OldForm CHAR(1) NOT NULL, NewForm CHAR(1) NOT NULL);
INSERT INTO @f (PartID, OldForm, NewForm) VALUES
(4352,'M','C'),
(4382,'M','S'),
(4394,'M','S'),
(4395,'M','S'),
(4396,'M','S'),
(4397,'M','S'),
(4398,'M','S'),
(4399,'M','S'),
(4400,'M','S'),
(4407,'M','S'),
(4408,'M','S'),
(4411,'M','S'),
(4418,'M','S'),
(4420,'M','S'),
(4423,'M','S'),
(4424,'M','S'),
(4427,'M','S'),
(4429,'M','S'),
(4432,'M','S'),
(4433,'M','S'),
(4440,'M','S'),
(4443,'M','S'),
(4447,'M','S'),
(4449,'M','S'),
(4450,'M','S'),
(4463,'M','S'),
(4464,'M','S'),
(4468,'M','S'),
(4500,'M','S'),
(4505,'M','S'),
(4515,'M','S'),
(4519,'M','S'),
(4520,'M','S'),
(4521,'M','S'),
(4522,'M','S'),
(4523,'M','S'),
(4524,'M','S'),
(4525,'M','S'),
(4526,'M','S'),
(4527,'M','S'),
(4528,'M','S'),
(4529,'M','S'),
(4530,'M','S'),
(4535,'M','S'),
(4539,'M','S'),
(4540,'M','S'),
(4541,'M','S'),
(4542,'M','S'),
(4544,'M','S'),
(4545,'M','S'),
(4547,'M','S'),
(4549,'M','S'),
(4550,'M','S'),
(4553,'M','S'),
(4556,'M','S'),
(4558,'M','S'),
(4560,'M','S'),
(4562,'M','S'),
(4563,'M','S'),
(4565,'M','S'),
(4568,'M','S'),
(4570,'M','S'),
(4583,'S','M'),
(4584,'S','M'),
(4586,'M','S'),
(4590,'M','S'),
(4593,'M','S'),
(4594,'M','S'),
(4596,'M','S'),
(4599,'M','S'),
(4600,'M','S'),
(4601,'M','S'),
(4602,'M','S'),
(4603,'M','S'),
(4604,'M','S'),
(4614,'S','M'),
(4615,'S','M'),
(4638,'M','S'),
(17443,'C','S'),
(17448,'C','S'),
(17449,'C','S'),
(17458,'C','S'),
(17460,'C','S'),
(17471,'C','S'),
(17472,'C','S'),
(17473,'C','S'),
(17474,'C','S'),
(17475,'C','S'),
(17476,'C','S'),
(17486,'S','M'),
(17498,'S','M'),
(17507,'C','M'),
(17591,'C','S'),
(17594,'M','S'),
(17645,'S','M'),
(17665,'S','M'),
(17710,'M','S');

BEGIN TRAN;
IF OBJECT_ID(N'Nexus.Parts_Bak99', N'U') IS NULL
    CREATE TABLE Nexus.Parts_Bak99 (PartID INT NOT NULL PRIMARY KEY, SteelForm CHAR(1) NULL, SavedAt DATETIME NOT NULL DEFAULT GETDATE());

INSERT INTO Nexus.Parts_Bak99 (PartID, SteelForm)
SELECT p.PartID, p.SteelForm FROM Nexus.Parts p JOIN @f f ON f.PartID = p.PartID AND p.SteelForm = f.OldForm
WHERE NOT EXISTS (SELECT 1 FROM Nexus.Parts_Bak99 b WHERE b.PartID = p.PartID);
DECLARE @backed int = @@ROWCOUNT;

UPDATE p SET SteelForm = f.NewForm FROM Nexus.Parts p JOIN @f f ON f.PartID = p.PartID AND p.SteelForm = f.OldForm;
DECLARE @changed int = @@ROWCOUNT;

SELECT @backed AS BackedUp, @changed AS Changed,
       (SELECT COUNT(*) FROM Nexus.Parts p JOIN @f f ON f.PartID = p.PartID AND p.SteelForm = f.NewForm) AS NowMatchingErp;
SELECT f.OldForm, f.NewForm, COUNT(*) AS n FROM @f f GROUP BY f.OldForm, f.NewForm ORDER BY n DESC;

IF @Commit = 1 COMMIT; ELSE ROLLBACK;
PRINT CASE WHEN @Commit = 1 THEN N'COMMITTED' ELSE N'DRY-RUN rolled back' END;
GO
SET NOEXEC OFF;
GO
