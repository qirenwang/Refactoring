-- Store the "Soil Texture Method" chosen on the data-entry form.
--
-- Page 4 of the form (Additional Sampling Information) asks, for the media
-- types In Aquatic Sediment and In Terrestrial Soil, for a Soil Texture
-- Classification and a Soil Texture Method. The classification is stored in
-- SampleDetails.SoilTexture. The method was shown in the form and in the
-- summary, but it had no column and the server did not read it, so it was
-- lost at every Save. Methods_Ref already lists the two methods (MethodType
-- 'SoilTexture', AppliesTo_SoilType = 1: "Soil texture by feel" and "Soil
-- texture by jar test").
--
-- What it does:
--   1. Adds SampleDetails.Method_SoilTexture_Num INT NULL after SoilTexture,
--      with an index. It holds the Methods_Ref ID of the method, or NULL when
--      no method was given.
--   2. Adds the foreign key FK_Sample_SoilTextureMethod to
--      Methods_Ref (MethodsUniqueID), ON UPDATE CASCADE. Column and key have
--      the same shape as MicroplasticsInSample.Method_Polymer_Num and its
--      FK_Micro_PolymerMethod.
-- No existing data is changed. The new column is NULL on every existing row:
-- the method of those samples was never stored, so there is nothing to carry
-- over.
--
-- Deployment order:
--   1. Back up the database (node scripts/backup-database.js).
--   2. Run this migration: node scripts/update-database.js db/20261219_add_soil_texture_method.sql
--      (the runner does not print SELECT results; run the pre-flight and
--      post-migration SELECTs by hand in phpMyAdmin if you want to see them).
--   3. Deploy the application code. This change is in routes/api.js and
--      public/js/form-handler.js.
--   For this migration by itself either order works. The old code ignores the
--   new column. The new code only writes columns that exist, so until this
--   migration has run it does what the old code did: the save succeeds and the
--   method is not stored.
--
--   A site that has not had db/20261117_relax_date_accessed_for_unpublished.sql
--   yet (the live site on 2026-12-19) gets both changes in one release, because
--   the same two files carry them: run that migration first and copy its four
--   files. The steps are in docs/HANDOVER.md, Part C.
--
-- Step 2 copies the table: a foreign key cannot be added in place while
-- foreign_key_checks is on. Saves wait while it runs. SampleDetails is small
-- (a few dozen rows on the live site), so this is well under a second, but
-- run it at a quiet moment.
--
-- Running it again is safe: each step first looks in INFORMATION_SCHEMA and
-- does nothing when the column or the foreign key is already there. A run
-- that stopped between the two steps is completed by running the file again.
--
-- Going back (the stored methods are lost):
--     ALTER TABLE `SampleDetails` DROP FOREIGN KEY `FK_Sample_SoilTextureMethod`;
--     ALTER TABLE `SampleDetails` DROP COLUMN `Method_SoilTexture_Num`;
-- The foreign key has to go first; dropping the column also drops its index.
--
-- Written for MariaDB 10.6 (production); it also runs unchanged on MySQL
-- 8.0.19+ (local test database).

-- ---------------------------------------------------------------------------
-- Pre-flight: the column and the foreign key as they are now (no rows before
-- the first run), and the methods the column may point to. (Informational;
-- the runner does not print it.)
-- ---------------------------------------------------------------------------
SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_COMMENT
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME = 'SampleDetails'
  AND COLUMN_NAME = 'Method_SoilTexture_Num';

SELECT CONSTRAINT_NAME, CONSTRAINT_TYPE
FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
WHERE CONSTRAINT_SCHEMA = DATABASE()
  AND TABLE_NAME = 'SampleDetails'
  AND CONSTRAINT_NAME = 'FK_Sample_SoilTextureMethod';

SELECT `MethodsUniqueID`, `Method_Code`, `Method_Label`
FROM `Methods_Ref`
WHERE `MethodType` = 'SoilTexture'
ORDER BY `SortOrder`, `MethodsUniqueID`;

-- ---------------------------------------------------------------------------
-- Step 1: SampleDetails.Method_SoilTexture_Num and its index (idempotent).
-- ---------------------------------------------------------------------------
SET @has_soil_texture_method = (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'SampleDetails'
      AND COLUMN_NAME = 'Method_SoilTexture_Num'
);
SET @add_soil_texture_method_sql = IF(
    @has_soil_texture_method = 0,
    'ALTER TABLE `SampleDetails`
       ADD COLUMN `Method_SoilTexture_Num` INT(11) NULL DEFAULT NULL
           COMMENT ''Method used for the soil texture classification (Methods_Ref ID, MethodType SoilTexture); NULL when not given''
           AFTER `SoilTexture`,
       ADD KEY `FK_Sample_SoilTextureMethod` (`Method_SoilTexture_Num`)',
    'SELECT ''SampleDetails.Method_SoilTexture_Num already exists'' AS notice'
);
PREPARE add_soil_texture_method_stmt FROM @add_soil_texture_method_sql;
EXECUTE add_soil_texture_method_stmt;
DEALLOCATE PREPARE add_soil_texture_method_stmt;

-- ---------------------------------------------------------------------------
-- Step 2: the foreign key to Methods_Ref (idempotent).
-- ---------------------------------------------------------------------------
SET @has_soil_texture_method_fk = (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
    WHERE CONSTRAINT_SCHEMA = DATABASE()
      AND TABLE_NAME = 'SampleDetails'
      AND CONSTRAINT_NAME = 'FK_Sample_SoilTextureMethod'
      AND CONSTRAINT_TYPE = 'FOREIGN KEY'
);
SET @add_soil_texture_method_fk_sql = IF(
    @has_soil_texture_method_fk = 0,
    'ALTER TABLE `SampleDetails`
       ADD CONSTRAINT `FK_Sample_SoilTextureMethod`
           FOREIGN KEY (`Method_SoilTexture_Num`) REFERENCES `Methods_Ref` (`MethodsUniqueID`)
           ON UPDATE CASCADE',
    'SELECT ''FK_Sample_SoilTextureMethod already exists'' AS notice'
);
PREPARE add_soil_texture_method_fk_stmt FROM @add_soil_texture_method_fk_sql;
EXECUTE add_soil_texture_method_fk_stmt;
DEALLOCATE PREPARE add_soil_texture_method_fk_stmt;

-- ---------------------------------------------------------------------------
-- Post-migration check: expect one column row (int(11), nullable) and one
-- FOREIGN KEY row.
-- ---------------------------------------------------------------------------
SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_COMMENT
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME = 'SampleDetails'
  AND COLUMN_NAME = 'Method_SoilTexture_Num';

SELECT CONSTRAINT_NAME, CONSTRAINT_TYPE
FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
WHERE CONSTRAINT_SCHEMA = DATABASE()
  AND TABLE_NAME = 'SampleDetails'
  AND CONSTRAINT_NAME = 'FK_Sample_SoilTextureMethod';
