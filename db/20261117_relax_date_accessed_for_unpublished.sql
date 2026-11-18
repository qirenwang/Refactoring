-- Relax chk_date_accessed: the access date becomes optional for the
-- Unpublished data-source types (5-8).
--
-- Rule update of 2026-11-17: an unpublished data source may record the date it
-- was accessed, but does not have to. Until now the date was required for
-- type 4 (Public Database or Data Repository) and had to be NULL for every
-- other type.
--
--   source type                                  old rule       new rule
--   1-3  Published: article, book, report        must be NULL   must be NULL  (unchanged)
--   4    Public Database or Data Repository      required       required      (unchanged)
--   5-8  Unpublished                             must be NULL   optional
--
-- It needs db/20261105_redesign_data_source_tables.sql applied first (the
-- DataSourceReference table and its chk_date_accessed CHECK). What it does:
--   1. Self-check: stops before changing anything if an existing row would
--      break the new rule (see below).
--   2. Drops the CHECK constraint chk_date_accessed and creates it again under
--      the same name with the new rule:
--        (source_type_id = 4 AND date_accessed IS NOT NULL)
--        OR (source_type_id IN (5, 6, 7, 8))
--        OR (source_type_id IN (1, 2, 3) AND date_accessed IS NULL)
--   3. Updates the comment of the date_accessed column (its type, NULL-ability
--      and position stay as they are).
-- Nothing else is touched: no data, no other table, column or constraint.
--
-- Deployment order:
--   1. Back up the database (node scripts/backup-database.js).
--   2. Run this migration: node scripts/update-database.js db/20261117_relax_date_accessed_for_unpublished.sql
--      (the runner does not print SELECT results; run the pre-flight and
--      post-migration SELECTs by hand in phpMyAdmin if you want to see them).
--   3. Then deploy the application code (public/js/publication-form-utils.js,
--      routes/api.js, public/js/form-handler.js, views/data_forms/formpage2.ejs).
--   Migration first: the new code lets a user save an access date for a type
--   5-8 source, which the old CHECK rejects, so that save would fail with a
--   constraint error. The old code never sends a date for those types, so it
--   keeps working against the relaxed CHECK in the meantime.
--
-- Running it again is safe: it drops and re-creates the same constraint and
-- re-applies the same comment, so the end state is the same. Type 5-8 rows
-- that were given a date after the first run satisfy the new rule and do not
-- trip the self-check.
--
-- If a run stops part-way (for example the connection is lost between the
-- DROP and the ADD in step 2), the table can be left without
-- chk_date_accessed. Check with
--     SELECT CONSTRAINT_NAME, CHECK_CLAUSE FROM INFORMATION_SCHEMA.CHECK_CONSTRAINTS
--     WHERE CONSTRAINT_SCHEMA = DATABASE() AND CONSTRAINT_NAME = 'chk_date_accessed';
-- and run the file again: it puts the constraint back. Until then the
-- application's own validation still enforces the rule.
--
-- Going back to the strict rule (only if the rule change is withdrawn; the
-- access dates entered for types 5-8 are lost). Deploy the old application
-- code first, then:
--     UPDATE `DataSourceReference` SET `date_accessed` = NULL
--     WHERE `source_type_id` IN (5, 6, 7, 8);
--     ALTER TABLE `DataSourceReference` DROP CONSTRAINT `chk_date_accessed`;
--     ALTER TABLE `DataSourceReference` ADD CONSTRAINT `chk_date_accessed`
--         CHECK ((`source_type_id` = 4 AND `date_accessed` IS NOT NULL)
--             OR (`source_type_id` <> 4 AND `date_accessed` IS NULL));
--
-- Written for MariaDB 10.6 (production); it also runs unchanged on MySQL
-- 8.0.19+ (local test database). That is why the old constraint is dropped
-- with DROP CONSTRAINT inside a guarded prepared statement, not with the
-- MariaDB-only "DROP CONSTRAINT IF EXISTS" or the MySQL-only "DROP CHECK".

-- ---------------------------------------------------------------------------
-- Pre-flight: the constraint as it is now, and how many data sources of each
-- type carry an access date. (Informational; the runner does not print it.)
-- ---------------------------------------------------------------------------
SELECT CONSTRAINT_NAME, CHECK_CLAUSE
FROM INFORMATION_SCHEMA.CHECK_CONSTRAINTS
WHERE CONSTRAINT_SCHEMA = DATABASE() AND CONSTRAINT_NAME = 'chk_date_accessed';

SELECT `source_type_id`, COUNT(*) AS data_sources, COUNT(`date_accessed`) AS with_access_date
FROM `DataSourceReference`
GROUP BY `source_type_id`
ORDER BY `source_type_id`;

-- ---------------------------------------------------------------------------
-- Step 1: self-check (before any change). No existing row may break the NEW
-- rule, or re-creating the constraint in step 2 would fail after the old one
-- has been dropped, leaving the table without the rule. While the old
-- constraint is in force this cannot happen (the old rule is the stricter
-- one); the check guards a database where the constraint is missing. A row
-- that breaks the new rule is a type-4 source without a date or a type 1-3
-- source with one:
--     SELECT `data_source_id`, `source_type_id`, `date_accessed`
--     FROM `DataSourceReference`
--     WHERE (`source_type_id` = 4 AND `date_accessed` IS NULL)
--        OR (`source_type_id` IN (1, 2, 3) AND `date_accessed` IS NOT NULL);
-- Fix those rows, then run the migration again.
-- SIGNAL only works inside stored programs, so the abort selects from a table
-- that does not exist and whose name is the message; the runner sends the file
-- as one multi-statement query, so that error stops the run:
--     Table '<db>.ABORTED - date_accessed breaks the new rule - fix rows first' doesn't exist
-- ---------------------------------------------------------------------------
SET @bad_date_rows = (SELECT COUNT(*) FROM `DataSourceReference`
                      WHERE NOT ((`source_type_id` = 4 AND `date_accessed` IS NOT NULL)
                              OR (`source_type_id` IN (5, 6, 7, 8))
                              OR (`source_type_id` IN (1, 2, 3) AND `date_accessed` IS NULL)));
SET @sql = IF(@bad_date_rows > 0,
    'SELECT * FROM `ABORTED - date_accessed breaks the new rule - fix rows first`',
    'SELECT ''self-check passed: no row breaks the new date_accessed rule'' AS notice');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------------
-- Step 2: replace the constraint (same name, new rule). The DROP is guarded
-- so the file also runs on a database where the constraint is missing; the
-- ADD is not, so anything unexpected here fails loudly instead of leaving the
-- old rule in place unnoticed.
-- ---------------------------------------------------------------------------
SET @has_chk = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.CHECK_CONSTRAINTS
                WHERE CONSTRAINT_SCHEMA = DATABASE() AND CONSTRAINT_NAME = 'chk_date_accessed');
SET @sql = IF(@has_chk > 0,
    'ALTER TABLE `DataSourceReference` DROP CONSTRAINT `chk_date_accessed`',
    'SELECT ''chk_date_accessed is not present, nothing to drop'' AS notice');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

ALTER TABLE `DataSourceReference` ADD CONSTRAINT `chk_date_accessed`
    CHECK ((`source_type_id` = 4 AND `date_accessed` IS NOT NULL)
        OR (`source_type_id` IN (5, 6, 7, 8))
        OR (`source_type_id` IN (1, 2, 3) AND `date_accessed` IS NULL));

-- ---------------------------------------------------------------------------
-- Step 3: the column comment (what phpMyAdmin shows next to the column).
-- MODIFY without FIRST / AFTER keeps the column where it is.
-- ---------------------------------------------------------------------------
ALTER TABLE `DataSourceReference` MODIFY COLUMN `date_accessed` DATE NULL
    COMMENT 'Access date: required for type 4 (Public Database or Data Repository), optional for types 5-8 (Unpublished), NULL for types 1-3';

-- ---------------------------------------------------------------------------
-- Post-migration check: the constraint and the column as they are now.
-- ---------------------------------------------------------------------------
SELECT CONSTRAINT_NAME, CHECK_CLAUSE
FROM INFORMATION_SCHEMA.CHECK_CONSTRAINTS
WHERE CONSTRAINT_SCHEMA = DATABASE() AND CONSTRAINT_NAME = 'chk_date_accessed';

SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, ORDINAL_POSITION, COLUMN_COMMENT
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'DataSourceReference' AND COLUMN_NAME = 'date_accessed';
