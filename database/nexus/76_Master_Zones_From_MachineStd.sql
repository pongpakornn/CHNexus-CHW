/* ============================================================================
   CHR-Nexus 76: ZONE & WORKSTATION INFORMATION › zones copied from PRODUCTION PLAN • MACHINE STD (data only)
   ----------------------------------------------------------------------------
   one zone per DEPT + GROUP of the active machines (ProductionPlan.Machines)
     ZoneCode = DEPT-GROUP   (GROUP names repeat across departments, ZoneCode must be unique)
     ZoneName = the SUB GROUPs of that group, joined with ", " (NULL when the group has none)
   insert only: an existing ZoneCode is never changed · no workstation / line-side store / link to Machine STD
   CreatedBy = 'SCRIPT76' (rollback deletes only those rows) · Re-runnable · CHR-Nexus only
   ============================================================================ */
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET NOCOUNT ON;
IF DB_NAME() <> N'CHR-Nexus'
BEGIN
    RAISERROR(N'Run this script on the CHR-Nexus database only.', 16, 1);
    RETURN;
END;
IF OBJECT_ID(N'Master.ProductionZones', N'U') IS NULL OR OBJECT_ID(N'ProductionPlan.Machines', N'U') IS NULL
BEGIN
    RAISERROR(N'Run 74_Master_Zones_Workstations.sql first.', 16, 1);
    RETURN;
END;

WITH g AS (
    SELECT UPPER(LTRIM(RTRIM(Dept))) + N'-' + UPPER(LTRIM(RTRIM(GroupName))) AS ZoneCode,
           Dept, GroupName, MIN(SortNo) AS SortNo
    FROM ProductionPlan.Machines
    WHERE IsActive = 1 AND NULLIF(LTRIM(RTRIM(GroupName)), N'') IS NOT NULL
    GROUP BY Dept, GroupName
), s AS (
    SELECT g.ZoneCode,
           (SELECT STRING_AGG(x.SubGroup, N', ') WITHIN GROUP (ORDER BY x.SortNo)
            FROM (SELECT LTRIM(RTRIM(m.SubGroup)) AS SubGroup, MIN(m.SortNo) AS SortNo
                  FROM ProductionPlan.Machines m
                  WHERE m.IsActive = 1 AND m.Dept = g.Dept AND m.GroupName = g.GroupName AND NULLIF(LTRIM(RTRIM(m.SubGroup)), N'') IS NOT NULL
                  GROUP BY LTRIM(RTRIM(m.SubGroup))) x) AS ZoneName
    FROM g
)
INSERT INTO Master.ProductionZones (ZoneCode, ZoneName, Status, CreatedBy, UpdatedBy)
SELECT LEFT(s.ZoneCode, 50), LEFT(s.ZoneName, 200), N'ACTIVE', N'SCRIPT76', N'SCRIPT76'
FROM s
WHERE NOT EXISTS (SELECT 1 FROM Master.ProductionZones z WHERE z.ZoneCode = LEFT(s.ZoneCode, 50));

PRINT CONCAT(N'zones added: ', @@ROWCOUNT);
GO
