SET NOCOUNT ON;
-- T: tables
SELECT 'T', s.name, t.name, (SELECT SUM(p.rows) FROM sys.partitions p WHERE p.object_id=t.object_id AND p.index_id IN (0,1)), CONVERT(varchar(10),t.create_date,120), '', '', '', ''
FROM sys.tables t JOIN sys.schemas s ON s.schema_id=t.schema_id;
-- C: columns
SELECT 'C', s.name, t.name, c.column_id, c.name,
 TYPE_NAME(c.user_type_id) + CASE WHEN TYPE_NAME(c.user_type_id) IN ('varchar','char','varbinary','binary') THEN '('+CASE WHEN c.max_length=-1 THEN 'MAX' ELSE CAST(c.max_length AS varchar) END+')'
   WHEN TYPE_NAME(c.user_type_id) IN ('nvarchar','nchar') THEN '('+CASE WHEN c.max_length=-1 THEN 'MAX' ELSE CAST(c.max_length/2 AS varchar) END+')'
   WHEN TYPE_NAME(c.user_type_id) IN ('decimal','numeric') THEN '('+CAST(c.precision AS varchar)+','+CAST(c.scale AS varchar)+')' ELSE '' END,
 CAST(c.is_nullable AS char(1)) + CAST(c.is_identity AS char(1)) + CAST(c.is_computed AS char(1)),
 ISNULL(REPLACE(REPLACE(dc.definition,'|','/'),CHAR(13)+CHAR(10),' '),''),
 CASE WHEN EXISTS (SELECT 1 FROM sys.index_columns ic JOIN sys.indexes i ON i.object_id=ic.object_id AND i.index_id=ic.index_id WHERE i.is_primary_key=1 AND ic.object_id=c.object_id AND ic.column_id=c.column_id) THEN 'PK' ELSE '' END
FROM sys.columns c JOIN sys.tables t ON t.object_id=c.object_id JOIN sys.schemas s ON s.schema_id=t.schema_id
LEFT JOIN sys.default_constraints dc ON dc.object_id=c.default_object_id;
-- F: foreign keys
SELECT 'F', SCHEMA_NAME(pt.schema_id), pt.name, pc.name, SCHEMA_NAME(rt.schema_id)+'.'+rt.name, rc.name, f.name, '', ''
FROM sys.foreign_key_columns fc JOIN sys.foreign_keys f ON f.object_id=fc.constraint_object_id
JOIN sys.tables pt ON pt.object_id=fc.parent_object_id JOIN sys.columns pc ON pc.object_id=fc.parent_object_id AND pc.column_id=fc.parent_column_id
JOIN sys.tables rt ON rt.object_id=fc.referenced_object_id JOIN sys.columns rc ON rc.object_id=fc.referenced_object_id AND rc.column_id=fc.referenced_column_id;
-- I: unique / indexes
SELECT 'I', SCHEMA_NAME(t.schema_id), t.name, i.name, CASE WHEN i.is_unique=1 THEN 'U' ELSE '' END,
 STUFF((SELECT ','+c.name FROM sys.index_columns ic JOIN sys.columns c ON c.object_id=ic.object_id AND c.column_id=ic.column_id WHERE ic.object_id=i.object_id AND ic.index_id=i.index_id AND ic.is_included_column=0 ORDER BY ic.key_ordinal FOR XML PATH('')),1,1,''),
 ISNULL(REPLACE(i.filter_definition,'|','/'),''), '', ''
FROM sys.indexes i JOIN sys.tables t ON t.object_id=i.object_id WHERE i.is_primary_key=0 AND i.type>0;
-- K: check constraints
SELECT 'K', SCHEMA_NAME(t.schema_id), t.name, k.name, REPLACE(REPLACE(k.definition,'|','/'),CHAR(13)+CHAR(10),' '), '', '', '', ''
FROM sys.check_constraints k JOIN sys.tables t ON t.object_id=k.parent_object_id;
-- G: triggers
SELECT 'G', SCHEMA_NAME(t.schema_id), t.name, tr.name, '', '', '', '', '' FROM sys.triggers tr JOIN sys.tables t ON t.object_id=tr.parent_id;
-- S: synonyms
SELECT 'S', SCHEMA_NAME(schema_id), name, base_object_name, '', '', '', '', '' FROM sys.synonyms;
-- V: views / procs / functions
SELECT 'V', SCHEMA_NAME(schema_id), name, type_desc, '', '', '', '', '' FROM sys.objects WHERE type IN ('V','P','FN','IF','TF');
