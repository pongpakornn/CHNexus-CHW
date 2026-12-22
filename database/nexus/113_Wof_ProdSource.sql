-- ============================================================================
-- 113_Wof_ProdSource.sql : WORK ORDER FOLLOW - per-plan production source  (CHR-Nexus only, ADD-only)
--   นนท์ 2026-12-02: AUTO PROD rows came from EDP for every plan; other users' work may use other sources.
--   PC.WoPlans.ProdSource VARCHAR(10) NOT NULL DEFAULT 'EDP'  ('EDP' = PROD_D/PROD_N from EDP marked cards, 'NONE' = typed by hand)
--   Existing plans get 'EDP' through the default, so RAMPAI keeps working exactly as before.
--   Safe to re-run. Rollback: 113_Wof_ProdSource_rollback.sql
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'PC.WoPlans', N'U') IS NULL BEGIN RAISERROR(N'Run 62 first - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'PC.WoPlans', N'ProdSource') IS NULL
    ALTER TABLE PC.WoPlans ADD ProdSource VARCHAR(10) NOT NULL CONSTRAINT DF_WoPlans_ProdSource DEFAULT ('EDP') WITH VALUES;
GO
IF OBJECT_ID(N'PC.CK_WoPlans_ProdSource', N'C') IS NULL
    ALTER TABLE PC.WoPlans ADD CONSTRAINT CK_WoPlans_ProdSource CHECK (ProdSource IN ('EDP', 'NONE'));
GO
SELECT ProdSource, COUNT(*) AS Plans FROM PC.WoPlans GROUP BY ProdSource;
GO
