SET NOCOUNT ON;
SELECT (SELECT s.name + '.' + o.name AS n, o.type_desc AS t,
   CASE WHEN o.type = 'TR' THEN OBJECT_SCHEMA_NAME(o.parent_object_id) + '.' + OBJECT_NAME(o.parent_object_id) END AS [on],
   CONVERT(varchar(10), o.create_date, 120) AS created, CONVERT(varchar(10), o.modify_date, 120) AS modified,
   m.definition AS def,
   (SELECT DISTINCT COALESCE(d.referenced_schema_name, 'dbo') + '.' + d.referenced_entity_name AS r
      FROM sys.sql_expression_dependencies d WHERE d.referencing_id = o.object_id AND d.referenced_database_name IS NULL FOR JSON PATH) AS refs,
   (SELECT DISTINCT d.referenced_database_name + '.' + COALESCE(d.referenced_schema_name, 'dbo') + '.' + d.referenced_entity_name AS r
      FROM sys.sql_expression_dependencies d WHERE d.referencing_id = o.object_id AND d.referenced_database_name IS NOT NULL FOR JSON PATH) AS ext
 FROM sys.objects o JOIN sys.schemas s ON s.schema_id = o.schema_id JOIN sys.sql_modules m ON m.object_id = o.object_id
 WHERE o.is_ms_shipped = 0 ORDER BY 1 FOR JSON PATH) AS j;
