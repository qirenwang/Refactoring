'use strict';

// Soil texture on form page 4 has two fields. The class is stored in
// SampleDetails.SoilTexture as its label, while the form's dropdown works with
// the SoilTexture_Ref ID, so the edit form has to get the ID back. The method
// had no column at all and was dropped at every Save; it is now stored in
// SampleDetails.Method_SoilTexture_Num (db/20261219_add_soil_texture_method.sql).
//
// These tests need no database: the helpers that query take the connection as
// an argument, and the migration and database_init.sql are checked as text.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const {
    resolveSoilTextureLabel,
    resolveSoilTextureFormValue,
    resolveSoilTextureMethodId,
    buildSampleFormData
} = require('../routes/api')._internals;

const projectRoot = path.join(__dirname, '..');
const read = relativePath => fs.readFileSync(path.join(projectRoot, relativePath), 'utf8');

// ---------- reference rows and a stand-in for the mysql2 connection ----------

const SOIL_TEXTURES = [
    { SoilTextureUniqueID: 3, SoilTexture_Code: 'Sandy loam' },
    { SoilTextureUniqueID: 6, SoilTexture_Code: 'Loam' },
    // A code stored with stray spaces still has to match its trimmed label.
    { SoilTextureUniqueID: 11, SoilTexture_Code: ' Silt loam ' }
];

const METHODS = [
    { MethodsUniqueID: 2, MethodType: 'Polymer', AppliesTo_MP: 1, AppliesTo_Debris: 1, AppliesTo_SoilType: null },
    { MethodsUniqueID: 11, MethodType: 'SoilTexture', AppliesTo_MP: null, AppliesTo_Debris: null, AppliesTo_SoilType: 1 },
    { MethodsUniqueID: 12, MethodType: 'SoilTexture', AppliesTo_MP: null, AppliesTo_Debris: null, AppliesTo_SoilType: 1 },
    { MethodsUniqueID: 13, MethodType: 'Percent', AppliesTo_MP: 1, AppliesTo_Debris: 1, AppliesTo_SoilType: null }
];

function fakeConnection({ sampleRow = null } = {}) {
    const log = [];
    const normalize = sql => sql.replace(/\s+/g, ' ').trim();

    async function execute(sql, params = []) {
        const q = normalize(sql);
        log.push({ q, params });

        if (q.startsWith('SELECT SoilTexture_Code FROM SoilTexture_Ref WHERE SoilTextureUniqueID = ?')) {
            return [SOIL_TEXTURES.filter(row => row.SoilTextureUniqueID === params[0])];
        }
        if (q.startsWith('SELECT SoilTextureUniqueID FROM SoilTexture_Ref WHERE TRIM(SoilTexture_Code) = ?')) {
            // utf8mb4_unicode_ci compares without regard to case.
            const wanted = String(params[0]).toLowerCase();
            return [SOIL_TEXTURES.filter(row => row.SoilTexture_Code.trim().toLowerCase() === wanted).slice(0, 1)];
        }
        if (q.startsWith('SELECT MethodsUniqueID FROM Methods_Ref WHERE MethodsUniqueID = ? AND MethodType = ?')) {
            const appliesColumn = /AND `(\w+)` = 1/.exec(q)[1];
            return [METHODS.filter(row =>
                row.MethodsUniqueID === params[0] && row.MethodType === params[1] && row[appliesColumn] === 1
            )];
        }
        if (q.startsWith('SELECT sd.*, se.*, l.*,')) {
            return [sampleRow ? [sampleRow] : []];
        }
        if (q.startsWith('SELECT * FROM MicroplasticsInSample') || q.startsWith('SELECT * FROM FragmentsInSample')) {
            return [[]];
        }
        throw new Error(`Unexpected query: ${q}`);
    }

    return { execute, query: execute, log };
}

// ---------- soil texture class: label in the database, ID in the form ----------

test('the class posted as an ID is stored as its label', async () => {
    const connection = fakeConnection();
    assert.equal(await resolveSoilTextureLabel(connection, '3'), 'Sandy loam');
    assert.equal(await resolveSoilTextureLabel(connection, 11), 'Silt loam');
    // A label passes through; nothing is stored for an empty value.
    assert.equal(await resolveSoilTextureLabel(connection, 'Sandy loam'), 'Sandy loam');
    assert.equal(await resolveSoilTextureLabel(connection, ''), null);
    assert.equal(await resolveSoilTextureLabel(connection, undefined), null);
});

test('the edit form gets the ID of a stored label', async () => {
    const connection = fakeConnection();
    assert.equal(await resolveSoilTextureFormValue(connection, 'Sandy loam'), '3');
    assert.equal(await resolveSoilTextureFormValue(connection, '  Loam '), '6');
    assert.equal(await resolveSoilTextureFormValue(connection, 'sandy LOAM'), '3');
    assert.equal(await resolveSoilTextureFormValue(connection, 'Silt loam'), '11');
});

test('a stored ID, an unknown label and an empty value go to the form unchanged', async () => {
    const connection = fakeConnection();
    // Rows saved before labels were stored hold the ID as text.
    assert.equal(await resolveSoilTextureFormValue(connection, '6'), '6');
    assert.equal(await resolveSoilTextureFormValue(connection, 'Peat'), 'Peat');
    assert.equal(await resolveSoilTextureFormValue(connection, null), '');
    assert.equal(await resolveSoilTextureFormValue(connection, undefined), '');
    assert.equal(await resolveSoilTextureFormValue(connection, '   '), '');
    // Only the unknown label needed a look-up.
    assert.deepEqual(connection.log.map(entry => entry.params), [['Peat']]);
});

test('saving what the edit form received stores the same label again', async () => {
    const connection = fakeConnection();
    for (const label of ['Sandy loam', 'Loam', 'Silt loam']) {
        const formValue = await resolveSoilTextureFormValue(connection, label);
        assert.equal(await resolveSoilTextureLabel(connection, formValue), label);
    }
});

// ---------- soil texture method ----------

// The form has the method only for the two soil media types.
const soil = fields => ({ media_type: 'in_soil', ...fields });

test('a soil-texture method ID is accepted and returned as a number', async () => {
    const connection = fakeConnection();
    assert.equal(await resolveSoilTextureMethodId(connection, soil({ soil_texture_method: '12' })), 12);
    assert.equal(await resolveSoilTextureMethodId(connection, soil({ soil_texture_method: 11 })), 11);
    assert.equal(await resolveSoilTextureMethodId(connection, soil({ soilTextureMethod: '11' })), 11);
    assert.equal(
        await resolveSoilTextureMethodId(connection, { media_type: 'soil_sediment', soil_texture_method: '11' }),
        11
    );

    // It is checked against the SoilTexture methods that apply to soil type.
    const [query] = connection.log;
    assert.match(query.q, /AND `AppliesTo_SoilType` = 1/);
    assert.deepEqual(query.params, [12, 'SoilTexture']);
});

test('no method given means NULL, without a look-up', async () => {
    const connection = fakeConnection();
    for (const fields of [{}, { soil_texture_method: '' }, { soil_texture_method: null }, { soil_texture_method: undefined }, { soil_texture_method: '   ' }]) {
        assert.equal(await resolveSoilTextureMethodId(connection, soil(fields)), null);
    }
    assert.equal(connection.log.length, 0);
});

test('for a medium without soil texture a left-over method is ignored, valid or not', async () => {
    // The form clears the field when the medium changes; a value that still
    // arrives (an API client, old form state) must neither be stored on a
    // water sample nor make its save fail.
    const connection = fakeConnection();
    for (const mediaType of ['water', 'soil_litter', 'mixed_composite', undefined, '']) {
        for (const value of ['12', '13', 'jar test']) {
            assert.equal(
                await resolveSoilTextureMethodId(connection, { media_type: mediaType, soil_texture_method: value }),
                null,
                `media ${JSON.stringify(mediaType)}, value ${JSON.stringify(value)}`
            );
        }
    }
    assert.equal(connection.log.length, 0);
});

test('a method of another kind, an unknown ID or text is refused with status 400', async () => {
    const connection = fakeConnection();
    const refused = [
        ['13', /soil texture method is not valid for this data group/],   // a percent method
        ['2', /soil texture method is not valid for this data group/],    // a polymer method
        ['999', /soil texture method is not valid for this data group/],
        ['jar test', /soil texture method must be a valid method reference ID/],
        ['0', /soil texture method must be a valid method reference ID/],
        ['-11', /soil texture method must be a valid method reference ID/],
        ['11.5', /soil texture method must be a valid method reference ID/]
    ];
    for (const [value, message] of refused) {
        await assert.rejects(
            resolveSoilTextureMethodId(connection, soil({ soil_texture_method: value })),
            error => error.statusCode === 400 && message.test(error.message),
            `value ${JSON.stringify(value)}`
        );
    }
});

// ---------- what the edit form receives ----------

// The joined row GET /api/my-samples/:id/form-data reads, reduced to a
// terrestrial-soil sample (the other columns are simply absent).
function soilSampleRow(overrides = {}) {
    return {
        SamplingEvent_Num: 7,
        LocationID_Num: 3,
        LocationName: 'Test field',
        MediaType_SelectID: 2,
        MediaTypeOverall: 'In Soil/Sediment',
        MediaSubType: 'terrestrial_soil',
        StartYear: 2026,
        SoilTexture: 'Sandy loam',
        Method_SoilTexture_Num: 12,
        ...overrides
    };
}

test('the edit form gets the class as its ID and the stored method', async () => {
    const formData = await buildSampleFormData(fakeConnection({ sampleRow: soilSampleRow() }), 15, 1);
    assert.equal(formData.media_type, 'in_soil');
    assert.equal(formData.soil_texture, '3');
    assert.equal(formData.soil_texture_method, '12');
});

test('a sample whose only page-4 values are the class or the method opens with page 4 shown', async () => {
    // additional_info decides whether the edit form shows the page-4 fields.
    const both = await buildSampleFormData(fakeConnection({ sampleRow: soilSampleRow() }), 15, 1);
    assert.equal(both.additional_info, 'yes');

    const classOnly = await buildSampleFormData(
        fakeConnection({ sampleRow: soilSampleRow({ Method_SoilTexture_Num: null }) }), 15, 1
    );
    assert.equal(classOnly.soil_texture_method, '');
    assert.equal(classOnly.additional_info, 'yes');

    const methodOnly = await buildSampleFormData(
        fakeConnection({ sampleRow: soilSampleRow({ SoilTexture: null }) }), 15, 1
    );
    assert.equal(methodOnly.soil_texture, '');
    assert.equal(methodOnly.additional_info, 'yes');

    const neither = await buildSampleFormData(
        fakeConnection({ sampleRow: soilSampleRow({ SoilTexture: null, Method_SoilTexture_Num: null }) }), 15, 1
    );
    assert.equal(neither.additional_info, 'no');
});

test('before the migration has run the edit form simply has no method', async () => {
    // sd.* has no Method_SoilTexture_Num column yet.
    const row = soilSampleRow();
    delete row.Method_SoilTexture_Num;
    const formData = await buildSampleFormData(fakeConnection({ sampleRow: row }), 15, 1);
    assert.equal(formData.soil_texture, '3');
    assert.equal(formData.soil_texture_method, '');
});

// ---------- both save paths write the column ----------

test('create and update write Method_SoilTexture_Num next to SoilTexture', () => {
    const source = read('routes/api.js');
    // Resolved (and validated) once per save, in both paths.
    assert.equal(
        (source.match(/const soilTextureMethodId = await resolveSoilTextureMethodId\(connection, formData\);/g) || []).length,
        2
    );
    // Create: the value map and the INSERT map built from it.
    assert.match(source, /SoilTexture: soilTextureVal,\n {16}Method_SoilTexture_Num: soilTextureMethodId,/);
    assert.match(
        source,
        /SoilTexture: sampleDetailsData\.SoilTexture,\n {16}Method_SoilTexture_Num: sampleDetailsData\.Method_SoilTexture_Num,/
    );
    // Update: the UPDATE map. It always writes the column, so clearing the
    // dropdown (or changing the media type) clears the stored method.
    assert.match(source, /SoilTexture: soilTextureVal,\n {8}Method_SoilTexture_Num: soilTextureMethodId,/);
});

// ---------- migration and database_init.sql ----------

const migration = read('db/20261219_add_soil_texture_method.sql');
// What actually runs: comment lines removed (the header quotes the SQL for
// going back, which must not count as part of the script).
const executable = migration.replace(/^\s*--.*$/gm, '');

const COLUMN_COMMENT =
    'Method used for the soil texture classification (Methods_Ref ID, MethodType SoilTexture); NULL when not given';

test('the migration adds the column with its index once, after SoilTexture', () => {
    assert.match(
        executable,
        /SET @has_soil_texture_method = \(\s+SELECT COUNT\(\*\)\s+FROM INFORMATION_SCHEMA\.COLUMNS\s+WHERE TABLE_SCHEMA = DATABASE\(\)\s+AND TABLE_NAME = 'SampleDetails'\s+AND COLUMN_NAME = 'Method_SoilTexture_Num'\s+\);/
    );
    assert.match(executable, /IF\(\s+@has_soil_texture_method = 0,\s+'ALTER TABLE `SampleDetails`/);
    assert.match(
        executable,
        /ADD COLUMN `Method_SoilTexture_Num` INT\(11\) NULL DEFAULT NULL\s+COMMENT ''([^']+)''\s+AFTER `SoilTexture`,\s+ADD KEY `FK_Sample_SoilTextureMethod` \(`Method_SoilTexture_Num`\)'/
    );
    assert.equal(/COMMENT ''([^']+)''/.exec(executable)[1], COLUMN_COMMENT);
    assert.equal((executable.match(/ADD COLUMN/g) || []).length, 1);
});

test('the migration adds the foreign key to Methods_Ref once', () => {
    assert.match(
        executable,
        /SET @has_soil_texture_method_fk = \(\s+SELECT COUNT\(\*\)\s+FROM INFORMATION_SCHEMA\.TABLE_CONSTRAINTS\s+WHERE CONSTRAINT_SCHEMA = DATABASE\(\)\s+AND TABLE_NAME = 'SampleDetails'\s+AND CONSTRAINT_NAME = 'FK_Sample_SoilTextureMethod'\s+AND CONSTRAINT_TYPE = 'FOREIGN KEY'\s+\);/
    );
    assert.match(
        executable,
        /IF\(\s+@has_soil_texture_method_fk = 0,\s+'ALTER TABLE `SampleDetails`\s+ADD CONSTRAINT `FK_Sample_SoilTextureMethod`\s+FOREIGN KEY \(`Method_SoilTexture_Num`\) REFERENCES `Methods_Ref` \(`MethodsUniqueID`\)\s+ON UPDATE CASCADE',/
    );
    assert.equal((executable.match(/ADD CONSTRAINT/g) || []).length, 1);
});

test('the migration changes nothing else and runs on both engines', () => {
    // No data change and nothing dropped: only the two guarded ALTERs.
    assert.doesNotMatch(executable, /\b(DELETE|INSERT|DROP|TRUNCATE|RENAME)\b/i);
    assert.doesNotMatch(executable, /\bUPDATE\b(?! CASCADE)/i);
    assert.equal((executable.match(/ALTER TABLE/g) || []).length, 2);
    // MariaDB-only spellings would break the local MySQL test database.
    assert.doesNotMatch(executable, /IF NOT EXISTS/i);
    // Each guarded statement is prepared, run and released.
    for (const name of ['add_soil_texture_method_stmt', 'add_soil_texture_method_fk_stmt']) {
        assert.match(executable, new RegExp(`PREPARE ${name} FROM @\\w+;\\s+EXECUTE ${name};\\s+DEALLOCATE PREPARE ${name};`));
    }
    // The way back is documented, foreign key first.
    assert.match(
        migration,
        /--\s+ALTER TABLE `SampleDetails` DROP FOREIGN KEY `FK_Sample_SoilTextureMethod`;\n--\s+ALTER TABLE `SampleDetails` DROP COLUMN `Method_SoilTexture_Num`;/
    );
});

test('database_init.sql builds the same column, index and foreign key', () => {
    const schema = read('database_init.sql');
    const start = schema.indexOf('CREATE TABLE `SampleDetails` (');
    assert.ok(start >= 0);
    const table = schema.slice(start, schema.indexOf(') ENGINE=InnoDB', start));

    assert.ok(
        table.includes(
            "  `SoilTexture` tinytext DEFAULT NULL COMMENT 'USDA Soil Texture Classification',\n" +
            `  \`Method_SoilTexture_Num\` int(11) DEFAULT NULL COMMENT '${COLUMN_COMMENT}',\n`
        ),
        'the column follows SoilTexture and carries the migration\'s comment'
    );
    assert.ok(table.includes('  KEY `FK_Sample_SoilTextureMethod` (`Method_SoilTexture_Num`),\n'));
    assert.ok(table.includes(
        '  CONSTRAINT `FK_Sample_SoilTextureMethod` FOREIGN KEY (`Method_SoilTexture_Num`) ' +
        'REFERENCES `Methods_Ref` (`MethodsUniqueID`) ON UPDATE CASCADE,\n'
    ));
    // Methods_Ref has to exist before SampleDetails refers to it.
    assert.ok(schema.indexOf('CREATE TABLE `Methods_Ref` (') < start);
    // The header names the newest migration that is already built in.
    assert.match(schema, /up to and including\n-- 20261219_add_soil_texture_method\.sql is already built in/);
});

test('the two soil-texture methods the column may point to are in the reference data', () => {
    const schema = read('database_init.sql');
    assert.match(schema, /\(11, 110, 'SoilTexture', NULL, NULL, 1, 'By_Feel', 'Soil texture by feel', /);
    assert.match(schema, /\(12, 120, 'SoilTexture', NULL, NULL, 1, 'Jar_Test', 'Soil texture by jar test', /);
});
