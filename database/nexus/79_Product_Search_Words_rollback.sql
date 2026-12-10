-- rollback 79: Product Control search back to the one-piece LIKE of script 66
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
-- @StkId: show only the parts in that stock (main = IsShowInMaster / other = row in Nexus.PartStocks), NULL = all
CREATE OR ALTER PROCEDURE Nexus.sp_GetPartForQR
    @SearchText NVARCHAR(100) = '',
    @StkId INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET @SearchText = ISNULL(TRIM(@SearchText), '');
    DECLARE @isMain BIT = ISNULL((SELECT IsMain FROM Nexus.Stocks WHERE StockID = @StkId), 0);
    DECLARE @like NVARCHAR(110) = '%' + @SearchText + '%';

    SELECT v.*,
           CASE WHEN @StkId IS NOT NULL AND @isMain = 0
                THEN ISNULL((SELECT ps.IsShow FROM Nexus.PartStocks ps WHERE ps.StockID = @StkId AND ps.PartID = v.PartID), 1)
                ELSE CASE WHEN v.IsShowInMaster = 1 AND NOT EXISTS (SELECT 1 FROM Nexus.Parts hp WHERE hp.PartID = v.PartID AND hp.MainHidden = 1) THEN 1 ELSE 0 END END AS IS_SHOW_VIEW
    FROM Nexus.vw_PartQRReady v
    WHERE
        (@StkId IS NULL
         OR (@isMain = 1 AND v.IsShowInMaster = 1)
         OR (@isMain = 0 AND EXISTS (SELECT 1 FROM Nexus.PartStocks ps WHERE ps.StockID = @StkId AND ps.PartID = v.PartID)))
    AND (
        @SearchText = ''
        OR (
            ISNULL(PartCode, '')        LIKE @like
            OR ISNULL(Description, '')  LIKE @like
            OR ISNULL(Supplier, '')     LIKE @like
            OR ISNULL(Bin, '')          LIKE @like
            OR ISNULL(Category, '')     LIKE @like
            OR ISNULL(Customer, '')     LIKE @like
            OR ISNULL(PartA, '')        LIKE @like
            OR ISNULL(PartB, '')        LIKE @like
            OR ISNULL(PartNumber, '')   LIKE @like
            OR ISNULL(Model, '')        LIKE @like
            OR EXISTS (SELECT 1 FROM Nexus.Coils c
                       WHERE c.PartID = v.PartID AND c.Status = 'IN' AND (@StkId IS NULL OR c.StockID = @StkId)
                         AND (c.CoilNo LIKE @like OR ISNULL(c.MotherCoil, '') LIKE @like))
        )
    )
    ORDER BY Category ASC, PartCode ASC
    OPTION (MAX_GRANT_PERCENT = 5);
END
GO
SET NOEXEC OFF;
