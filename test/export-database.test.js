'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const mysql = require('mysql2');

const projectRoot = path.join(__dirname, '..');
const {
    main,
    exportDatabase,
    collectExport,
    parseArgs,
    classifyTables,
    maskUserIds,
    assertReadOnlyStatement,
    buildSamplesSheet,
    buildXlsx,
    createZip,
    crc32,
    crc32Fallback,
    toXlsxCell,
    toXlsxText,
    csvField,
    toCsv,
    sanitizeSheetName,
    uniqueSheetNames,
    columnLetters,
    formatPartialDate,
    isOutsideIgnoredFolder,
    UsageError,
    USAGE,
    NEVER_EXPORT_TABLES,
    SAMPLE_SHEET_COLUMNS,
    DEFAULT_OUTPUT_DIRECTORY
} = require('../scripts/export-database');

// ---------------------------------------------------------------------------
// A small database in memory, shaped like the real one
// ---------------------------------------------------------------------------

const ACCOUNT_TABLES = ['users', 'password_reset_tokens', 'account_recovery_cooldowns', 'account_recovery_outbox', 'contact_submissions'];
const SECRET_NAME = 'Collected by Jane Doe and John Roe';
const SECRET_EMAIL = 'jane.doe@example.org';

function buildDatabase() {
    const t = (columns, rows, type = 'BASE TABLE') => ({
        type,
        columns: columns.map(([name, dataType, key = '']) => ({ name, dataType, key })),
        rows: rows.map(values => Object.fromEntries(columns.map(([name], index) => [name, values[index] === undefined ? null : values[index]])))
    });

    const tables = {
        // Account data: the export must never read these.
        users: t([['User_UniqueID', 'int', 'PRI'], ['username', 'varchar'], ['email', 'varchar'], ['password', 'varchar']], [
            [11, 'jane', SECRET_EMAIL, '$2a$10$hash'],
            [12, 'john', 'john.roe@example.org', '$2a$10$hash'],
            [13, 'kim', 'kim@example.org', '$2a$10$hash']
        ]),
        password_reset_tokens: t([['id', 'int', 'PRI'], ['user_id', 'int'], ['token', 'varchar']], [[1, 11, 'secret-token']]),
        account_recovery_cooldowns: t([['scope', 'varchar', 'PRI'], ['key_hash', 'binary', 'PRI']], []),
        account_recovery_outbox: t([['id', 'bigint', 'PRI'], ['payload_ciphertext', 'mediumtext']], []),
        contact_submissions: t([['id', 'int', 'PRI'], ['user_email', 'varchar']], [[1, SECRET_EMAIL]]),

        // On no list: must be reported, not exported.
        audit_log: t([['id', 'int', 'PRI'], ['message', 'text']], [[1, 'user 11 logged in']]),
        v_sample_overview: t([['SampleUniqueID', 'int']], [], 'VIEW'),

        // Reference lists.
        Units_Ref: t([['UnitsUniqueID', 'int', 'PRI'], ['SortOrder', 'int'], ['Units_Code', 'text'], ['Units_Desc', 'text'], ['DateEntered', 'date']], [
            [1, 10, 'L', 'Liters', '2026-05-18'],
            [2, 20, 'g', 'Grams', '2026-05-18']
        ]),
        Methods_Ref: t([['MethodsUniqueID', 'int', 'PRI'], ['SortOrder', 'int'], ['MethodType', 'text'], ['Method_Code', 'tinytext'], ['Method_Label', 'text']], [
            [4, 40, 'Polymer', 'FTIR', 'Fourier Transform Infrared Spectroscopy'],
            [11, 110, 'SoilTexture', 'By_Feel', 'Soil texture by feel'],
            [13, 130, 'Percent', 'By_mass', 'Percent calculation based on dry mass'],
            [14, 140, 'Percent', 'By_Count', 'Percent calculation based on item count']
        ]),
        MediaType_WithinLitterWaterSoil_Ref: t([['MediaTypeUniqueID', 'int', 'UNI'], ['MediaTypeOverall', 'text']], [
            [1, 'In Water'],
            [2, 'In Soil/Sediment']
        ]),
        WaterEnvType_Ref: t([['WaterEnv_UniqueID', 'int', 'UNI'], ['WaterEnv_Name', 'mediumtext']], [[2, 'River']]),
        WeatherType_Ref: t([['WeatherUniqueID', 'int', 'UNI'], ['WeatherType', 'mediumtext']], [[1, 'Sunny'], [3, 'Raining']]),
        'LocType_Env-Indoor_Ref': t([['LocTypeUniqueID', 'int', 'UNI'], ['LocType_Desc', 'text']], [[1, 'Environmental (Outdoors)']]),
        PolymerType_Ref: t([['PolymerUniqueID', 'int', 'PRI'], ['SortOrder', 'int'], ['Polymer_Code', 'varchar', 'UNI'], ['Polymer_FullName', 'varchar']], [
            [1, 10, 'PET', 'Polyethylene terephthalate'],
            [5, 50, 'PP', 'Polypropylene'],
            [20, 200, 'OTHER', 'Other Polymer']
        ]),
        ColorType_Ref: t([['ColorUniqueID', 'int', 'PRI'], ['SortOrder', 'int'], ['Color_Name', 'varchar']], [[5, 50, 'Black'], [6, 60, 'Blue']]),
        Form_Ref: t([['FormUniqueID', 'int', 'PRI'], ['SortOrder', 'int'], ['Form_Name', 'varchar']], [[1, 10, 'Fiber'], [4, 40, 'Film'], [8, 900, 'Other_Mixed']]),
        SizeClass_Ref: t([['SizeUniqueID', 'int', 'PRI'], ['SortOrder', 'int'], ['Size_Label', 'varchar']], [[4, 40, '100 μm - 1 mm'], [5, 50, '1 - 5 mm']]),
        Opacity_Ref: t([['OpacityUniqueID', 'int', 'PRI'], ['SortOrder', 'int'], ['Opacity_Label', 'text']], [[1, 10, 'Transparent or clear']]),
        Purpose_Ref: t([['PurposeUniqueID', 'int', 'PRI'], ['SortOrder', 'int'], ['Purpose_Code', 'varchar'], ['Purpose_Name', 'varchar', 'UNI']], [
            [1, 10, 'single_use', 'Products for consuming Food/Beverages one time'],
            [7, 990, 'unknown_purpose', 'Unknown purpose']
        ]),
        DataSourceTypeReference: t([['source_type_id', 'int', 'PRI'], ['SortOrder', 'int'], ['source_type_name', 'varchar'], ['publication_status', 'varchar']], [
            [1, 10, 'Journal Article', 'Published'],
            [5, 50, 'Research or Laboratory Data', 'Unpublished']
        ]),

        // Sample data.
        Location: t([
            ['Loc_UniqueID', 'int', 'PRI'], ['UserLocID_txt', 'mediumtext'], ['LocationName', 'varchar', 'UNI'], ['Location_Desc', 'mediumtext'],
            ['Env_Indoor_SelectID', 'int', 'MUL'], ['Lat_DecimalDegree', 'decimal'], ['Long_DecimalDegree', 'decimal'], ['City', 'mediumtext'],
            ['ZipCode', 'int'], ['DateCreated', 'datetime'], ['UserCreated', 'int', 'MUL']
        ], [
            [139, 'DR-1', 'Detroit River at Belle Isle', 'North shore', 1, '42.340000', '-82.985000', 'Detroit', 48207, '2026-11-07 10:00:00', 12],
            [140, null, 'Rouge River, site 2', '=HYPERLINK("http://example.org","click")', 1, '42.300000', '-83.150000', 'Dearborn', null, '2026-11-07 11:00:00', 11],
            [141, null, 'Unused location', 'no samples', null, null, null, null, null, '2026-11-08 09:00:00', 13]
        ]),
        DataSourceReference: t([
            ['data_source_id', 'int', 'PRI'], ['source_type_id', 'int', 'MUL'], ['authors_or_organization', 'mediumtext'], ['publication_year', 'int'],
            ['source_title', 'varchar'], ['date_accessed', 'date'], ['citation_text', 'mediumtext'], ['PubSource_Legacy', 'mediumtext'],
            ['EnteredBy', 'int', 'MUL'], ['DateEntered', 'date']
        ], [
            [1, 1, 'Smith, J.; Lee, K.', 2021, 'Microplastics in the Detroit River', null, 'Smith, J., & Lee, K. (2021). "Microplastics". J. Great Lakes Res.', null, 12, '2026-11-07'],
            [2, 5, 'SweetLab', null, 'Unpublished 2026 field campaign', '2026-11-01', null, null, null, '2026-11-07']
        ]),
        SamplingEvent: t([
            ['SamplingEventUniqueID', 'int', 'UNI'], ['LocationID_Num', 'int', 'MUL'], ['StartYear', 'smallint'], ['StartMonth', 'tinyint'], ['StartDay', 'tinyint'],
            ['EndYear', 'smallint'], ['EndMonth', 'tinyint'], ['EndDay', 'tinyint'], ['PublicationID_Num', 'int', 'MUL'], ['UserSamplingID', 'int', 'MUL'],
            ['AirTemp_C', 'decimal'], ['Weather_Current', 'int'], ['Weather_Precedent24', 'int'], ['SamplerNames', 'mediumtext'], ['DateEntered', 'datetime'],
            ['DeviceInstallationPeriod', 'enum'], ['SampleTime', 'time'], ['WeatherPrecedent24', 'int'], ['AdditionalNotes', 'mediumtext']
        ], [
            [1, 139, 2024, 5, 17, null, null, null, 1, 12, '18.500000', 1, null, SECRET_NAME, '2026-11-07 12:00:00', 'no', '09:30:00', 3, 'Calm day'],
            [2, 140, 2023, 8, null, 2023, 9, null, 2, 11, null, null, null, null, '2026-11-07 13:00:00', 'yes', null, null, '-5 C at night'],
            [3, 139, 2022, null, null, null, null, null, null, 12, null, null, null, null, '2026-11-07 14:00:00', 'no', null, null, null]
        ]),
        SampleDetails: t([
            ['SampleUniqueID', 'int', 'UNI'], ['SamplingEvent_Num', 'int', 'MUL'], ['MediaType_SelectID', 'int'], ['FragLargerThan5mm_Count', 'int'],
            ['Micro5mmAndSmaller_Count', 'int'], ['WaterEnvType_SelectID', 'int'], ['MediaSubType', 'varchar'], ['VolumeSampled', 'decimal'],
            ['SoilTexture', 'tinytext'], ['Method_SoilTexture_Num', 'int'], ['TotalSampleAmount', 'decimal'], ['SampleUnit_Num', 'int'],
            ['DateEntered', 'datetime'], ['FieldAddedLater', 'varchar']
        ], [
            [1, 1, 1, 3, 40, 2, 'freshwater', '12.500000', null, null, '12.500000', 1, '2026-11-07 12:00:01', 'x1'],
            [2, 2, 2, null, null, null, 'terrestrial_soil', null, 'Sandy loam', 11, '250.000000', 2, '2026-11-07 13:00:01', null],
            [3, 3, 1, null, 7, null, null, null, null, null, null, null, '2026-11-07 14:00:01', null],
            [4, 99, 1, null, null, null, null, null, null, null, null, null, '2026-11-07 15:00:01', null]
        ]),
        MicroplasticsInSample: t([
            ['Micro_UniqueID', 'int', 'PRI'], ['SampleDetails_Num', 'int', 'MUL'], ['Micro5mmAndSmaller_Count', 'int'], ['Method_Count_Num', 'int'],
            ['Method_Count_Legacy', 'text'], ['Mass_MP_Total', 'decimal'], ['Method_Polymer_Num', 'int'], ['Method_Polymer_Legacy', 'text'],
            ['Method_Polymer_Other', 'text'], ['PercentSize_1_5mm', 'int'], ['PercentColor_Clear', 'int'], ['DateEntered', 'datetime']
        ], [
            [10, 1, 42, null, null, '0.012300', 4, 'FTIR', null, 100, null, '2026-11-07 12:00:02'],
            [11, 3, null, null, 'Counted by eye', null, 77, null, 'home-made method', null, null, '2026-11-07 14:00:02']
        ]),
        FragmentsInSample: t([
            ['Fragment_UniqueID', 'int', 'PRI'], ['SampleDetails_Num', 'int', 'MUL'], ['Mass_Debris_Total', 'decimal'], ['FragLargerThan5mm_Count', 'int'],
            ['Method_Polymer_Num', 'int'], ['Method_Polymer_Legacy', 'text'], ['PercentForm_Film', 'int'], ['DateEntered', 'datetime']
        ], [
            [20, 1, '1.5000', 5, null, null, 100, '2026-11-07 12:00:03'],
            [21, 1, null, 1, null, null, null, '2026-11-07 12:00:04']
        ]),
        MicroplasticsPolymerDetails: t([
            ['MicroPolymerUniqueID', 'int', 'PRI'], ['MicroInSample_Num', 'int', 'MUL'], ['PolymerID_Num', 'int', 'MUL'], ['PolymerType_Legacy', 'varchar'],
            ['Percentage', 'decimal'], ['PolymerOther_Desc', 'varchar'], ['Method_PercentEstimate', 'tinytext'], ['DateEntered', 'datetime']
        ], [
            [100, 10, 20, 'OTHER', '40.0000', 'PTFE & <nylon>', '14', '2026-11-07 12:00:05'],
            [101, 10, 1, 'PET', '60.0000', null, '14', '2026-11-07 12:00:05']
        ]),
        FragmentsPolymerDetails: t([
            ['FragPolymerUniqueID', 'int', 'PRI'], ['FragInSample_Num', 'int', 'MUL'], ['PolymerID_Num', 'int', 'MUL'], ['PolymerType_Legacy', 'varchar'],
            ['Percentage', 'decimal'], ['PolymerOther_Desc', 'varchar'], ['Method_PercentEstimate', 'tinytext']
        ], [
            [200, 20, 5, 'PP', '100.0000', null, '13'],
            [201, 20, 9, 'PLA', '0.0000', null, 'by eye']
        ]),
        MicroplasticsColorDetails: t([
            ['MicroColor_UniqueID', 'int', 'PRI'], ['MicroInSample_Num', 'int', 'MUL'], ['MicroColor_Num', 'int'], ['MicroColor_Legacy', 'text'],
            ['MicroColorPercent', 'decimal'], ['Method_PercentEstimate', 'tinytext']
        ], [[300, 10, 6, 'Blue', '100.0000', '14']]),
        MicroplasticsFormDetails: t([
            ['MicroForm_UniqueID', 'int', 'PRI'], ['MicroInSample_Num', 'int', 'MUL'], ['MicroShape_Num', 'int'], ['MicroShape_Legacy', 'tinytext'],
            ['MicroShape_Percent', 'decimal'], ['MicroTexture_Num', 'int'], ['MicroTexture_Legacy', 'tinytext'], ['MicroTexture_Percent', 'decimal'],
            ['Method_PercentEstimate', 'tinytext']
        ], [
            [400, 10, 1, 'Fiber', '100.0000', null, null, null, '14'],
            [401, 10, null, null, null, 4, 'Film', '100.0000', '14']
        ]),
        MicroplasticsSizeDetails: t([
            ['MicroplasticsSize_UniqueID', 'int', 'PRI'], ['MicroInSample_Num', 'int', 'MUL'], ['MicroSize_Num', 'int'], ['MicroSize_Legacy', 'mediumtext'],
            ['MicroSizePercent', 'decimal'], ['Method_PercentEstimate', 'tinytext']
        ], [[500, 10, 5, '1 - 5 mm', '100.0000', '14']]),
        MicroplasticsOpacityDetails: t([
            ['MicroOpacityUniqueID', 'int', 'PRI'], ['MicroInSample_Num', 'int', 'MUL'], ['MicroOpacity_Num', 'int'], ['MicroOpacity_Legacy', 'text'],
            ['MicroOpacityPercent', 'decimal'], ['Method_PercentEstimate', 'tinytext']
        ], [[600, 10, 1, 'Transparent or clear', '100.0000', '14']]),
        FragmentsColorDetails: t([
            ['FragmentColor_UniqueID', 'int', 'PRI'], ['FragInSample_Num', 'int', 'MUL'], ['FragColor_Num', 'int'], ['FragColor_Legacy', 'text'],
            ['FragColorPercent', 'decimal'], ['Method_PercentEstimate', 'tinytext']
        ], [[700, 20, 5, 'Black', '100.0000', '13']]),
        FragmentsFormDetails: t([
            ['FragForm_UniqueID', 'int', 'PRI'], ['FragInSample_Num', 'int', 'MUL'], ['FragForm_Num', 'int'], ['FragForm_Legacy', 'text'],
            ['FragFormPercent', 'decimal'], ['Method_PercentEstimate', 'tinytext']
        ], [[800, 20, 8, 'Other_Mixed', '100.0000', '13']]),
        FragmentsOpacityDetails: t([
            ['FragOpacity_UniqueID', 'int', 'PRI'], ['FragInSample_Num', 'int', 'MUL'], ['FragOpacity_Num', 'int'], ['FragOpacity_Legacy', 'text'],
            ['FragOpacityPercent', 'decimal'], ['Method_PercentEstimate', 'tinytext']
        ], [[900, 20, 1, 'Transparent or clear', '100.0000', '13']]),
        FragmentsPurposes: t([
            ['FragPurposeUniqueID', 'int', 'PRI'], ['FragInSample_Num', 'int', 'MUL'], ['Purpose_Num', 'int'], ['Purpose_Legacy', 'text'],
            ['Percent_Purpose', 'decimal'], ['Method_PercentEstimate', 'tinytext']
        ], [
            [1000, 20, 7, 'unknown_purpose', '25.5000', '13'],
            [1001, 20, 1, 'single_use', '74.5000', '13']
        ]),
        // No key at all, and a column with a foreign key to users that the
        // script has never heard of.
        RamanDetails: t([['Raman_UniqueID', 'int'], ['SampleDetails_Num', 'int', 'MUL'], ['Wavelength', 'int', 'MUL'], ['DateEntered', 'date'], ['ReviewedBy', 'int', 'MUL']], [
            [1, 1, 2, '2026-11-07', 13]
        ]),
        // A detail table added after the script was written.
        MicroplasticsDensityDetails: t([['MicroDensity_UniqueID', 'int', 'PRI'], ['MicroInSample_Num', 'int', 'MUL'], ['Density', 'decimal'], ['Extra', 'json']], [
            [1, 10, '1.380000', { method: 'float', "it's": true }]
        ])
    };

    const foreignKeys = [
        ['SamplingEvent', 'UserSamplingID', 'users'],
        ['SamplingEvent', 'LocationID_Num', 'Location'],
        ['Location', 'UserCreated', 'users'],
        ['DataSourceReference', 'EnteredBy', 'users'],
        ['RamanDetails', 'ReviewedBy', 'users'],
        ['SampleDetails', 'SamplingEvent_Num', 'SamplingEvent'],
        ['SampleDetails', 'SampleUnit_Num', 'Units_Ref']
    ];

    return { tables, foreignKeys };
}

const CONTROL_STATEMENTS = [
    'SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ',
    'START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY',
    'COMMIT',
    'ROLLBACK'
];

// Stands in for a mysql2 connection: it has query() and escape() and nothing
// else, answers the statements the export sends, and refuses everything else.
function fakeConnection({ database = buildDatabase(), failOnTable = null, forbiddenTables = [...ACCOUNT_TABLES, 'audit_log', 'v_sample_overview'] } = {}) {
    const log = [];
    const unquote = identifier => identifier.trim().replace(/^`|`$/g, '').replace(/``/g, '`');

    async function query(sql, params) {
        log.push({ sql, params });
        if (CONTROL_STATEMENTS.includes(sql)) return [{}];

        if (sql.includes('FROM information_schema.TABLES')) {
            return [Object.entries(database.tables).map(([name, table]) => ({ TABLE_NAME: name, TABLE_TYPE: table.type }))];
        }
        if (sql.includes('FROM information_schema.COLUMNS')) {
            return [Object.entries(database.tables).flatMap(([name, table]) => table.columns.map(column => ({
                TABLE_NAME: name, COLUMN_NAME: column.name, DATA_TYPE: column.dataType, COLUMN_KEY: column.key
            })))];
        }
        if (sql.includes('FROM information_schema.KEY_COLUMN_USAGE')) {
            return [database.foreignKeys.map(([table, column, referenced]) => ({
                TABLE_NAME: table, COLUMN_NAME: column, REFERENCED_TABLE_NAME: referenced
            }))];
        }

        const match = /^SELECT (.+) FROM (`(?:[^`]|``)+`) ORDER BY (.+)$/.exec(sql);
        if (!match) throw new Error(`Unexpected statement: ${sql}`);
        const tableName = unquote(match[2]);
        if (forbiddenTables.includes(tableName)) throw new Error(`The export read ${tableName}`);
        if (tableName === failOnTable) throw new Error(`Table '${tableName}' is marked as crashed`);
        const table = database.tables[tableName];
        if (!table) throw new Error(`Table '${tableName}' doesn't exist`);

        const selected = match[1].split(', ').map(unquote);
        const order = match[3].split(', ').map(unquote);
        for (const column of [...selected, ...order]) {
            if (!table.columns.some(candidate => candidate.name === column)) throw new Error(`Unknown column '${column}'`);
        }
        const rows = table.rows
            .map(row => Object.fromEntries(selected.map(column => [column, row[column]])))
            .sort((a, b) => order.map(column => Number(a[column]) - Number(b[column])).find(difference => difference !== 0) || 0);
        return [rows];
    }

    return { connection: { query, escape: value => mysql.escape(value) }, log, database };
}

function silentLog() {
    const lines = { log: [], warn: [], error: [] };
    return {
        lines,
        log: message => lines.log.push(String(message)),
        warn: message => lines.warn.push(String(message)),
        error: message => lines.error.push(String(message))
    };
}

function temporaryDirectory(t) {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'export-database-test-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    return directory;
}

// ---------------------------------------------------------------------------
// Reading an .xlsx back, with nothing but zlib
// ---------------------------------------------------------------------------

// Bit by bit, so it shares no code with the table-driven one in the script.
function independentCrc32(buffer) {
    let crc = ~0;
    for (const byte of buffer) {
        crc ^= byte;
        for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xEDB88320 & -(crc & 1));
    }
    return ~crc >>> 0;
}

function readZip(buffer) {
    const end = buffer.lastIndexOf(Buffer.from([0x50, 0x4B, 0x05, 0x06]));
    assert.ok(end >= 0, 'end-of-central-directory record');
    assert.equal(end + 22, buffer.length, 'nothing after the end record');
    const count = buffer.readUInt16LE(end + 10);
    assert.equal(buffer.readUInt16LE(end + 8), count);
    const directorySize = buffer.readUInt32LE(end + 12);
    let offset = buffer.readUInt32LE(end + 16);
    assert.equal(offset + directorySize, end, 'the central directory ends where the end record starts');

    const entries = new Map();
    let expectedLocalOffset = 0;
    for (let index = 0; index < count; index += 1) {
        assert.equal(buffer.readUInt32LE(offset), 0x02014B50, 'central directory signature');
        const method = buffer.readUInt16LE(offset + 10);
        const checksum = buffer.readUInt32LE(offset + 16);
        const compressedSize = buffer.readUInt32LE(offset + 20);
        const size = buffer.readUInt32LE(offset + 24);
        const nameLength = buffer.readUInt16LE(offset + 28);
        const extraLength = buffer.readUInt16LE(offset + 30);
        const commentLength = buffer.readUInt16LE(offset + 32);
        const localOffset = buffer.readUInt32LE(offset + 42);
        const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLength);

        assert.equal(localOffset, expectedLocalOffset, `${name}: local header follows the previous entry`);
        assert.equal(buffer.readUInt32LE(localOffset), 0x04034B50, `${name}: local header signature`);
        assert.equal(buffer.readUInt16LE(localOffset + 8), method, `${name}: same method in both headers`);
        assert.equal(buffer.readUInt32LE(localOffset + 14), checksum, `${name}: same CRC in both headers`);
        assert.equal(buffer.readUInt32LE(localOffset + 18), compressedSize, `${name}: same compressed size`);
        assert.equal(buffer.readUInt32LE(localOffset + 22), size, `${name}: same size`);
        const localNameLength = buffer.readUInt16LE(localOffset + 26);
        const localExtraLength = buffer.readUInt16LE(localOffset + 28);
        assert.equal(buffer.toString('utf8', localOffset + 30, localOffset + 30 + localNameLength), name);

        const start = localOffset + 30 + localNameLength + localExtraLength;
        assert.equal(method, 8, `${name}: deflate`);
        const data = zlib.inflateRawSync(buffer.subarray(start, start + compressedSize));
        assert.equal(data.length, size, `${name}: size after inflating`);
        assert.equal(independentCrc32(data), checksum, `${name}: CRC-32`);
        assert.ok(!entries.has(name), `${name}: listed once`);
        entries.set(name, data.toString('utf8'));

        expectedLocalOffset = start + compressedSize;
        offset += 46 + nameLength + extraLength + commentLength;
    }
    assert.equal(offset, end);
    return entries;
}

// Every part the export writes is simple enough to check without a parser:
// tags must nest, attributes must be quoted, text must be escaped.
function assertWellFormedXml(xml, name) {
    const declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
    assert.ok(xml.startsWith(declaration), `${name}: XML declaration`);
    const body = xml.slice(declaration.length);
    assert.doesNotMatch(body, /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/, `${name}: no character XML forbids`);
    assert.doesNotMatch(body, /&(?!(amp|lt|gt|quot);)/, `${name}: every & starts an entity`);

    const stack = [];
    let roots = 0;
    let position = 0;
    const tag = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+="[^"<>]*")*)\s*(\/?)>/y;
    while (position < body.length) {
        const next = body.indexOf('<', position);
        const text = body.slice(position, next === -1 ? body.length : next);
        assert.ok(!text.includes('>'), `${name}: stray > near ${position}`);
        if (stack.length === 0) assert.equal(text.trim(), '', `${name}: text outside the root element`);
        if (next === -1) break;
        tag.lastIndex = next;
        const match = tag.exec(body);
        assert.ok(match, `${name}: malformed tag at ${next}: ${body.slice(next, next + 60)}`);
        const [, closing, tagName, , selfClosing] = match;
        if (closing) {
            assert.equal(stack.pop(), tagName, `${name}: </${tagName}> closes the open element`);
        } else {
            if (stack.length === 0) roots += 1;
            if (!selfClosing) stack.push(tagName);
        }
        position = tag.lastIndex;
    }
    assert.deepEqual(stack, [], `${name}: every element is closed`);
    assert.equal(roots, 1, `${name}: one root element`);
}

const unescapeXml = text => text
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

function cellReference(reference) {
    const [, letters, row] = /^([A-Z]+)(\d+)$/.exec(reference);
    let column = 0;
    for (const letter of letters) column = column * 26 + letter.charCodeAt(0) - 64;
    return { column: column - 1, row: Number(row) - 1 };
}

function readWorkbook(buffer) {
    const parts = readZip(buffer);
    for (const [name, xml] of parts) assertWellFormedXml(xml, name);

    const strings = [...parts.get('xl/sharedStrings.xml').matchAll(/<si><t xml:space="preserve">([^<]*)<\/t><\/si>/g)]
        .map(match => unescapeXml(match[1]));
    const sheetNames = [...parts.get('xl/workbook.xml').matchAll(/<sheet name="([^"]*)" sheetId="(\d+)" r:id="rId(\d+)"\/>/g)]
        .map(match => unescapeXml(match[1]));

    const sheets = new Map();
    sheetNames.forEach((name, index) => {
        const xml = parts.get(`xl/worksheets/sheet${index + 1}.xml`);
        const grid = [];
        const cells = new Map();
        for (const match of xml.matchAll(/<c r="([A-Z]+\d+)"( t="s")?(?: s="([123])")?><v>([^<]*)<\/v><\/c>/g)) {
            const { column, row } = cellReference(match[1]);
            const cell = { value: match[2] ? strings[Number(match[4])] : Number(match[4]), isText: Boolean(match[2]), bold: match[3] === '1' || match[3] === '3', raw: match[4] };
            cells.set(match[1], cell);
            grid[row] = grid[row] || [];
            grid[row][column] = cell;
        }
        assert.equal(cells.size, (xml.match(/<c /g) || []).length, `${name}: every cell was understood`);

        const header = (grid[0] || []).map(cell => (cell ? cell.value : undefined));
        const records = grid.slice(1).map(row => Object.fromEntries(header.map((title, column) => [title, row && row[column] ? row[column].value : null])));
        sheets.set(name, { xml, cells, grid, header, records });
    });
    return { parts, strings, sheetNames, sheets };
}

async function exportToDirectory(t, options = {}) {
    const fake = fakeConnection(options.fake);
    const log = silentLog();
    const outDir = temporaryDirectory(t);
    const result = await exportDatabase({
        connection: fake.connection,
        databaseName: 'sweetlab_test',
        formats: options.formats || ['xlsx'],
        outDir,
        includeNames: Boolean(options.includeNames),
        now: new Date(2026, 11, 20, 14, 3, 22),
        log
    });
    return { statements: fake.log, database: fake.database, log, outDir, result };
}

// ---------------------------------------------------------------------------
// Command line
// ---------------------------------------------------------------------------

test('the default is one xlsx workbook, without names', () => {
    assert.deepEqual(parseArgs([]), { formats: ['xlsx'], outDir: null, includeNames: false, help: false });
    assert.equal(path.basename(DEFAULT_OUTPUT_DIRECTORY), 'exports');
    assert.equal(path.dirname(DEFAULT_OUTPUT_DIRECTORY), projectRoot);
});

test('--format, --out, --include-names and --help are understood', () => {
    assert.deepEqual(parseArgs(['--format=csv']).formats, ['csv']);
    assert.deepEqual(parseArgs(['--format=sql']).formats, ['sql']);
    assert.deepEqual(parseArgs(['--format=XLSX']).formats, ['xlsx']);
    assert.deepEqual(parseArgs(['--format=all']).formats, ['xlsx', 'csv', 'sql']);
    assert.equal(parseArgs(['--include-names']).includeNames, true);
    assert.equal(parseArgs(['--help']).help, true);
    assert.equal(parseArgs(['--out=some/folder']).outDir, path.resolve(process.cwd(), 'some/folder'));
    assert.equal(parseArgs(['--out=/tmp/x']).outDir, path.resolve('/tmp/x'));
});

test('anything else on the command line is a usage error', () => {
    for (const argv of [['--format=pdf'], ['--format='], ['--out='], ['--format', 'csv'], ['--out'], ['--execute'], ['backup.sql'], ['--include-name']]) {
        assert.throws(() => parseArgs(argv), UsageError, argv.join(' '));
    }
});

test('main() answers 2 for wrong usage and a missing DB_NAME, 0 for --help, and connects in neither case', async () => {
    const connect = () => { throw new Error('must not connect'); };

    const wrong = silentLog();
    assert.equal(await main(['--format=pdf'], { DB_NAME: 'x' }, { log: wrong, createConnection: connect }), 2);
    assert.match(wrong.lines.error.join('\n'), /Unknown format "pdf"/);

    const help = silentLog();
    assert.equal(await main(['--help'], {}, { log: help, createConnection: connect }), 0);
    assert.deepEqual(help.lines.log, [USAGE]);
    for (const option of ['--format=xlsx|csv|sql|all', '--out=<directory>', '--include-names', '--help', '--env-file=.env.production']) {
        assert.ok(USAGE.includes(option), option);
    }

    const noName = silentLog();
    assert.equal(await main([], { DB_HOST: '127.0.0.1' }, { log: noName, createConnection: connect }), 2);
    assert.match(noName.lines.error.join('\n'), /DB_NAME is required/);
});

test('main() prints the database and host before connecting, passes the five DB_* values on, and answers 0', async t => {
    const fake = fakeConnection();
    const log = silentLog();
    const outDir = temporaryDirectory(t);
    let options = null;
    let ended = 0;
    const code = await main([`--out=${outDir}`], {
        DB_HOST: 'db.example.test', DB_PORT: '33307', DB_USER: 'reader', DB_PASS: 'throwaway', DB_NAME: 'sweetlab_test'
    }, {
        log,
        createConnection: async received => {
            assert.equal(log.lines.log[0], 'Database: sweetlab_test @ db.example.test:33307', 'announced before the connection is made');
            options = received;
            return { ...fake.connection, end: async () => { ended += 1; } };
        }
    });

    assert.equal(code, 0, log.lines.error.join('\n'));
    assert.deepEqual(
        { host: options.host, port: options.port, user: options.user, password: options.password, database: options.database },
        { host: 'db.example.test', port: 33307, user: 'reader', password: 'throwaway', database: 'sweetlab_test' }
    );
    assert.equal(options.dateStrings, true, 'dates arrive as text');
    assert.notEqual(options.multipleStatements, true);
    assert.equal(ended, 1, 'the connection is closed');
    assert.equal(fs.readdirSync(outDir).filter(name => name.endsWith('.xlsx')).length, 1);
    assert.doesNotMatch(log.lines.log.join('\n'), /throwaway/, 'the password is never printed');
});

test('main() answers 1 when the export fails, and still closes the connection', async t => {
    const log = silentLog();
    assert.equal(await main([], { DB_NAME: 'x' }, { log, createConnection: async () => { throw new Error('connect ECONNREFUSED'); } }), 1);
    assert.match(log.lines.error.join('\n'), /Export failed: connect ECONNREFUSED/);

    const fake = fakeConnection({ failOnTable: 'SampleDetails' });
    const second = silentLog();
    const outDir = temporaryDirectory(t);
    let ended = 0;
    const code = await main([`--out=${outDir}`], { DB_NAME: 'sweetlab_test' }, {
        log: second,
        createConnection: async () => ({ ...fake.connection, end: async () => { ended += 1; } })
    });
    assert.equal(code, 1);
    assert.equal(ended, 1);
    assert.deepEqual(fs.readdirSync(outDir), [], 'a failed export leaves no file behind');
});

// ---------------------------------------------------------------------------
// Read-only
// ---------------------------------------------------------------------------

test('only plain SELECT and SHOW statements pass the local guard', () => {
    for (const sql of [
        'SELECT `a` FROM `T` ORDER BY `a`',
        '  select 1 from dual',
        'SHOW CREATE TABLE `T`',
        ...CONTROL_STATEMENTS
    ]) {
        assert.doesNotThrow(() => assertReadOnlyStatement(sql), sql);
    }
    for (const sql of [
        'DELETE FROM `SampleDetails`',
        'UPDATE users SET role = 1',
        'INSERT INTO t VALUES (1)',
        'DROP TABLE `SampleDetails`',
        'SET FOREIGN_KEY_CHECKS=0',
        'START TRANSACTION',
        'START TRANSACTION WITH CONSISTENT SNAPSHOT',
        'SELECT * FROM t INTO OUTFILE "/tmp/x"',
        'SELECT * FROM t FOR UPDATE',
        'SELECT * FROM t LOCK IN SHARE MODE',
        'SELECTED',
        'CALL purge()',
        ''
    ]) {
        assert.throws(() => assertReadOnlyStatement(sql), /not a plain SELECT or SHOW/, sql);
    }
});

test('every statement the export sends is read-only, inside one READ ONLY snapshot transaction', async t => {
    const run = await exportToDirectory(t, { formats: ['xlsx', 'csv', 'sql'] });
    const statements = run.statements.map(entry => entry.sql);

    assert.deepEqual(statements.slice(0, 2), [
        'SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ',
        'START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY'
    ]);
    assert.equal(statements.at(-1), 'COMMIT');
    assert.equal(statements.filter(sql => CONTROL_STATEMENTS.includes(sql)).length, 3, 'set, start and commit, once each');

    const reads = statements.slice(2, -1);
    assert.ok(reads.length > 20);
    for (const sql of reads) {
        assert.match(sql, /^SELECT /, sql);
        assert.doesNotMatch(sql, /\b(INSERT|UPDATE|DELETE|REPLACE|ALTER|DROP|CREATE|TRUNCATE|RENAME|GRANT|REVOKE|LOCK|CALL|LOAD|HANDLER|OUTFILE|DUMPFILE|SET)\b|FOR UPDATE|;/i, sql);
    }
});

test('account tables, unknown tables and views are never read', async t => {
    const { statements: log } = await exportToDirectory(t, { formats: ['xlsx', 'csv', 'sql'] });
    const tablesRead = log.map(entry => /^SELECT .+ FROM `((?:[^`]|``)+)` ORDER BY/.exec(entry.sql)).filter(Boolean).map(match => match[1]);
    assert.ok(tablesRead.includes('SampleDetails'));
    for (const forbidden of [...NEVER_EXPORT_TABLES, 'audit_log', 'v_sample_overview']) {
        assert.ok(!tablesRead.includes(forbidden), forbidden);
    }
    // The only statements that are not of that shape read the catalogue.
    const others = log.map(entry => entry.sql).filter(sql => !/^SELECT .+ FROM `/.test(sql) && !CONTROL_STATEMENTS.includes(sql));
    assert.equal(others.length, 3);
    for (const sql of others) assert.match(sql, /FROM information_schema\.(TABLES|COLUMNS|KEY_COLUMN_USAGE) WHERE TABLE_SCHEMA = \?/);
    for (const entry of log.filter(candidate => candidate.params)) assert.deepEqual(entry.params, ['sweetlab_test']);
});

test('a failure rolls the transaction back and writes nothing', async t => {
    const fake = fakeConnection({ failOnTable: 'FragmentsPurposes' });
    const outDir = temporaryDirectory(t);
    await assert.rejects(
        exportDatabase({ connection: fake.connection, databaseName: 'sweetlab_test', formats: ['xlsx', 'csv', 'sql'], outDir, log: silentLog() }),
        /marked as crashed/
    );
    assert.equal(fake.log.at(-1).sql, 'ROLLBACK');
    assert.ok(!fake.log.some(entry => entry.sql === 'COMMIT'));
    assert.deepEqual(fs.readdirSync(outDir), []);
});

test('DB_NAME has no default', async () => {
    const fake = fakeConnection();
    await assert.rejects(collectExport({ connection: fake.connection, databaseName: '' }), /DB_NAME is required/);
    assert.deepEqual(fake.log, [], 'nothing was sent');
});

// ---------------------------------------------------------------------------
// Which tables
// ---------------------------------------------------------------------------

test('tables fall into sample data, reference lists, never exported, and not exported', () => {
    const database = buildDatabase();
    const selection = classifyTables(Object.entries(database.tables).map(([name, table]) => ({ TABLE_NAME: name, TABLE_TYPE: table.type })));

    assert.deepEqual(selection.data, [
        'Location', 'DataSourceReference', 'SamplingEvent', 'SampleDetails', 'MicroplasticsInSample', 'FragmentsInSample',
        'MicroplasticsPolymerDetails', 'MicroplasticsColorDetails', 'MicroplasticsFormDetails', 'MicroplasticsOpacityDetails', 'MicroplasticsSizeDetails',
        'FragmentsPolymerDetails', 'FragmentsColorDetails', 'FragmentsFormDetails', 'FragmentsOpacityDetails', 'FragmentsPurposes', 'RamanDetails',
        'MicroplasticsDensityDetails'
    ], 'parents first, a new detail table after the known ones');
    assert.deepEqual(selection.reference, [
        'ColorType_Ref', 'DataSourceTypeReference', 'Form_Ref', 'LocType_Env-Indoor_Ref', 'MediaType_WithinLitterWaterSoil_Ref', 'Methods_Ref',
        'Opacity_Ref', 'PolymerType_Ref', 'Purpose_Ref', 'SizeClass_Ref', 'Units_Ref', 'WaterEnvType_Ref', 'WeatherType_Ref'
    ]);
    assert.deepEqual([...selection.neverExported].sort(), [...NEVER_EXPORT_TABLES].sort());
    assert.deepEqual(selection.notExported, [
        { name: 'audit_log', reason: 'it is on none of the export lists' },
        { name: 'v_sample_overview', reason: 'it is a view, not a table' }
    ]);

    const everything = [...selection.data, ...selection.reference, ...selection.neverExported, ...selection.notExported.map(entry => entry.name)];
    assert.equal(everything.length, Object.keys(database.tables).length, 'every table is in exactly one group');
});

test('account tables stay out whatever the letter case, and whatever else their name matches', () => {
    const selection = classifyTables([
        { TABLE_NAME: 'USERS', TABLE_TYPE: 'BASE TABLE' },
        { TABLE_NAME: 'Password_Reset_Tokens', TABLE_TYPE: 'BASE TABLE' },
        { TABLE_NAME: 'sampledetails', TABLE_TYPE: 'BASE TABLE' },
        { TABLE_NAME: 'units_ref', TABLE_TYPE: 'BASE TABLE' },
        { TABLE_NAME: 'datasourcetypereference', TABLE_TYPE: 'BASE TABLE' },
        { TABLE_NAME: 'users_Ref_backup', TABLE_TYPE: 'BASE TABLE' },
        { TABLE_NAME: 'Publications', TABLE_TYPE: 'BASE TABLE' },
        { TABLE_NAME: 'SampleDetails_old', TABLE_TYPE: 'BASE TABLE' },
        { TABLE_NAME: Buffer.from('Opacity_Ref'), TABLE_TYPE: Buffer.from('BASE TABLE') }
    ]);
    assert.deepEqual(selection.neverExported, ['USERS', 'Password_Reset_Tokens']);
    assert.deepEqual(selection.data, ['sampledetails']);
    assert.deepEqual(selection.reference, ['datasourcetypereference', 'Opacity_Ref', 'units_ref']);
    assert.deepEqual(selection.notExported.map(entry => entry.name), ['users_Ref_backup', 'Publications', 'SampleDetails_old']);
});

test('the five account tables are on the never-export list', () => {
    assert.deepEqual([...NEVER_EXPORT_TABLES].sort(), [...ACCOUNT_TABLES].sort());
});

test('a table that is on no list is reported out loud and in the README, and is not exported', async t => {
    const { log, result, outDir } = await exportToDirectory(t);
    const warnings = log.lines.warn.join('\n');
    assert.match(warnings, /WARNING: audit_log was NOT exported: it is on none of the export lists/);
    assert.match(warnings, /WARNING: v_sample_overview was NOT exported: it is a view, not a table/);
    assert.match(log.lines.log.join('\n'), /Never exported \(account data\): .*users/);
    assert.deepEqual(result.notExported.map(entry => entry.name), ['audit_log', 'v_sample_overview']);
    assert.ok(!result.tables.some(table => table.name === 'audit_log'));

    const workbook = readWorkbook(fs.readFileSync(path.join(outDir, fs.readdirSync(outDir)[0])));
    assert.ok(!workbook.sheetNames.includes('audit_log'));
    const readme = workbook.sheets.get('README').grid.map(row => [...(row || [])].map(cell => (cell ? cell.value : '')).join(' | ')).join('\n');
    assert.match(readme, /audit_log \| Not exported: it is on none of the export lists\./);
    assert.match(readme, /users \| Account data: never exported\./);
});

// ---------------------------------------------------------------------------
// Privacy
// ---------------------------------------------------------------------------

test('account IDs become contributor codes, numbered by first appearance, the same in every table', () => {
    const table = (name, columns, rows) => ({ name, kind: 'data', columns: columns.map(column => ({ name: column, dataType: 'int', key: '' })), rows });
    // Given in the order the export reads them: Location and DataSourceReference before SamplingEvent.
    const tables = [
        table('Location', ['Loc_UniqueID', 'UserCreated'], [{ Loc_UniqueID: 1, UserCreated: 30 }, { Loc_UniqueID: 2, UserCreated: 7 }]),
        table('DataSourceReference', ['data_source_id', 'EnteredBy'], [{ data_source_id: 1, EnteredBy: null }, { data_source_id: 2, EnteredBy: 7 }]),
        table('SamplingEvent', ['SamplingEventUniqueID', 'UserSamplingID'], [
            { SamplingEventUniqueID: 1, UserSamplingID: 7 },
            { SamplingEventUniqueID: 2, UserSamplingID: 12 },
            { SamplingEventUniqueID: 3, UserSamplingID: 7 }
        ]),
        table('SampleDetails', ['SampleUniqueID', 'ApprovedBy'], [{ SampleUniqueID: 1, ApprovedBy: 12 }, { SampleUniqueID: 2, ApprovedBy: 99 }])
    ];
    const result = maskUserIds(tables, [{ table: 'SampleDetails', column: 'ApprovedBy', referencedTable: 'users' }]);

    assert.deepEqual(tables[2].rows.map(row => row.UserSamplingID), ['C01', 'C02', 'C01'], 'events decide the first codes');
    assert.deepEqual(tables[0].rows.map(row => row.UserCreated), ['C03', 'C01']);
    assert.deepEqual(tables[1].rows.map(row => row.EnteredBy), [null, 'C01'], 'an empty value stays empty');
    assert.deepEqual(tables[3].rows.map(row => row.ApprovedBy), ['C02', 'C04'], 'a column found through its foreign key');
    assert.deepEqual(tables[3].rows.map(row => row.SampleUniqueID), [1, 2], 'other columns are untouched');
    assert.equal(result.contributorCount, 4);
    assert.deepEqual(result.maskedColumns, ['SamplingEvent.UserSamplingID', 'Location.UserCreated', 'DataSourceReference.EnteredBy', 'SampleDetails.ApprovedBy']);
    assert.equal(tables[2].columns[1].dataType, 'varchar', 'a code is text, not a number');
    assert.equal(tables[2].columns[0].dataType, 'int');
});

test('the three known columns are masked even when the database declares no foreign key, in any letter case', () => {
    const tables = [
        { name: 'samplingevent', kind: 'data', columns: [{ name: 'usersamplingid', dataType: 'int', key: '' }], rows: [{ usersamplingid: 5 }] },
        { name: 'LOCATION', kind: 'data', columns: [{ name: 'USERCREATED', dataType: 'int', key: '' }], rows: [{ USERCREATED: 5 }] }
    ];
    maskUserIds(tables, []);
    assert.equal(tables[0].rows[0].usersamplingid, 'C01');
    assert.equal(tables[1].rows[0].USERCREATED, 'C01');
});

test('no account ID, account name or e-mail address reaches any output file', async t => {
    const { outDir, result, log } = await exportToDirectory(t, { formats: ['xlsx', 'csv', 'sql'] });
    assert.deepEqual(result.maskedColumns, [
        'SamplingEvent.UserSamplingID', 'Location.UserCreated', 'DataSourceReference.EnteredBy', 'RamanDetails.ReviewedBy'
    ]);
    assert.equal(result.contributorCount, 3);
    assert.match(log.lines.log.join('\n'), /Contributor codes \(3\) in place of account IDs/);

    const workbook = readWorkbook(fs.readFileSync(path.join(outDir, fs.readdirSync(outDir).find(name => name.endsWith('.xlsx')))));
    assert.deepEqual(workbook.sheets.get('SamplingEvent').records.map(row => row.UserSamplingID), ['C01', 'C02', 'C01']);
    assert.deepEqual(workbook.sheets.get('Location').records.map(row => row.UserCreated), ['C01', 'C02', 'C03']);
    assert.deepEqual(workbook.sheets.get('DataSourceReference').records.map(row => row.EnteredBy), ['C01', null]);
    assert.deepEqual(workbook.sheets.get('RamanDetails').records.map(row => row.ReviewedBy), ['C03']);
    assert.deepEqual(workbook.sheets.get('Samples').records.map(row => row.Contributor), ['C01', 'C02', 'C01', null]);

    const everything = [];
    const collect = directory => {
        for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
            const full = path.join(directory, entry.name);
            if (entry.isDirectory()) collect(full);
            else if (entry.name.endsWith('.xlsx')) everything.push(...readZip(fs.readFileSync(full)).values());
            else everything.push(fs.readFileSync(full, 'utf8'));
        }
    };
    collect(outDir);
    const text = everything.join('\n');
    for (const secret of [SECRET_EMAIL, 'john.roe@example.org', '$2a$10$hash', 'secret-token', 'user 11 logged in', SECRET_NAME, 'Jane Doe']) {
        assert.ok(!text.includes(secret), secret);
    }
    assert.ok(text.includes('Detroit River at Belle Isle'), 'the sample data itself is there');
});

test('SamplerNames is not even selected by default; --include-names exports it', async t => {
    const without = await exportToDirectory(t, { formats: ['xlsx', 'csv', 'sql'] });
    const eventQuery = without.statements.find(entry => entry.sql.includes('FROM `SamplingEvent`')).sql;
    assert.ok(!eventQuery.includes('SamplerNames'), eventQuery);
    assert.ok(eventQuery.includes('`AdditionalNotes`'));
    assert.deepEqual(without.result.skippedNameColumns, ['SamplingEvent.SamplerNames']);
    assert.match(without.log.lines.log.join('\n'), /Left out: SamplingEvent\.SamplerNames \(use --include-names to export it\)/);
    const plain = readWorkbook(fs.readFileSync(path.join(without.outDir, fs.readdirSync(without.outDir).find(name => name.endsWith('.xlsx')))));
    assert.ok(!plain.sheets.get('SamplingEvent').header.includes('SamplerNames'));
    assert.ok(!plain.sheets.get('Samples').header.includes('SamplerNames'));
    assert.ok(plain.strings.some(text => text.includes('Not exported: SamplingEvent.SamplerNames')), 'the README says so');

    const withNames = await exportToDirectory(t, { includeNames: true });
    assert.ok(withNames.statements.find(entry => entry.sql.includes('FROM `SamplingEvent`')).sql.includes('`SamplerNames`'));
    assert.deepEqual(withNames.result.skippedNameColumns, []);
    const named = readWorkbook(fs.readFileSync(path.join(withNames.outDir, fs.readdirSync(withNames.outDir)[0])));
    assert.equal(named.sheets.get('SamplingEvent').records[0].SamplerNames, SECRET_NAME);
    assert.equal(named.sheets.get('Samples').records[0].SamplerNames, SECRET_NAME);
    assert.ok(named.strings.some(text => text.includes('Exported because --include-names was given')));
    // Names are a separate switch: account IDs stay masked.
    assert.deepEqual(named.sheets.get('SamplingEvent').records.map(row => row.UserSamplingID), ['C01', 'C02', 'C01']);
});

// ---------------------------------------------------------------------------
// Cell values
// ---------------------------------------------------------------------------

test('DECIMAL and integer values become numbers, dates stay text, NULL stays empty', () => {
    assert.equal(toXlsxCell('12.500000', 'number'), 12.5);
    assert.equal(toXlsxCell('-83.045200', 'number'), -83.0452);
    assert.equal(toXlsxCell('0.000001', 'number'), 0.000001);
    assert.equal(toXlsxCell('100.0000', 'number'), 100);
    assert.equal(toXlsxCell(42, 'number'), 42);
    assert.equal(toXlsxCell(0, 'number'), 0);
    assert.equal(toXlsxCell('123456.123456', 'number'), 123456.123456);

    assert.equal(toXlsxCell('2026-11-07', 'text'), '2026-11-07');
    assert.equal(toXlsxCell('2026-11-07 12:00:00', 'text'), '2026-11-07 12:00:00');
    assert.equal(toXlsxCell('09:30:00', 'text'), '09:30:00');
    assert.equal(toXlsxCell('0012', 'text'), '0012', 'text that looks like a number is not turned into one');
    assert.equal(toXlsxCell(2021, 'text'), '2021');

    assert.equal(toXlsxCell(null, 'number'), null);
    assert.equal(toXlsxCell(undefined, 'text'), null);
});

test('what cannot be a faithful number stays text', () => {
    assert.equal(toXlsxCell('C01', 'number'), 'C01', 'a contributor code in a former number column');
    assert.equal(toXlsxCell('12345678901234567890', 'number'), '12345678901234567890', 'more digits than Excel keeps');
    assert.equal(toXlsxCell('1234567890.123456789', 'number'), '1234567890.123456789');
    assert.equal(toXlsxCell(123456789012345678901234567890n, 'number'), '123456789012345678901234567890');
    assert.equal(toXlsxCell('123456789012345', 'number'), 123456789012345, 'fifteen digits are fine');
    assert.equal(toXlsxCell('1e3', 'number'), 1000);
    assert.equal(toXlsxCell('', 'number'), '');
    assert.equal(toXlsxCell('12 mg', 'number'), '12 mg');
    assert.equal(toXlsxCell(Number.NaN, 'number'), 'NaN');
    assert.equal(toXlsxCell(Buffer.from([0xDE, 0xAD]), 'text'), '0xdead');
    assert.equal(toXlsxCell({ a: 1 }, 'text'), '{"a":1}');
});

test('without a declared type the JavaScript type decides', () => {
    assert.equal(toXlsxCell(7), 7);
    assert.equal(toXlsxCell('7'), '7');
});

test('partial dates are written as far as they are known', () => {
    assert.equal(formatPartialDate(2024, 5, 17), '2024-05-17');
    assert.equal(formatPartialDate(2024, 5, null), '2024-05');
    assert.equal(formatPartialDate(2024, null, null), '2024');
    assert.equal(formatPartialDate(2024, null, 17), '2024', 'a day without its month is not shown');
    assert.equal(formatPartialDate(null, 5, 17), null);
    assert.equal(formatPartialDate('2024', '12', '1'), '2024-12-01');
});

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

test('CSV fields are quoted as RFC 4180 asks', () => {
    assert.equal(csvField('plain'), 'plain');
    assert.equal(csvField('a,b'), '"a,b"');
    assert.equal(csvField('say "hi"'), '"say ""hi"""');
    assert.equal(csvField('line one\nline two'), '"line one\nline two"');
    assert.equal(csvField('carriage\rreturn'), '"carriage\rreturn"');
    assert.equal(csvField(' padded '), '" padded "');
    assert.equal(csvField(''), '');
    assert.equal(csvField(null), '');
    assert.equal(csvField(undefined), '');
    assert.equal(csvField(0), '0');
    assert.equal(csvField('12.500000'), '12.500000', 'the database text of a DECIMAL is kept');
    assert.equal(csvField('2026-11-07 12:00:00'), '2026-11-07 12:00:00');
    assert.equal(csvField('μm – 5 °C'), 'μm – 5 °C');
});

test('CSV text that Excel would run as a formula gets an apostrophe; numbers do not', () => {
    assert.equal(csvField('=1+1'), "'=1+1");
    assert.equal(csvField('+1 313 555 0100'), "'+1 313 555 0100");
    assert.equal(csvField('-5 C at night'), "'-5 C at night");
    assert.equal(csvField('@SUM(A1:A2)'), "'@SUM(A1:A2)");
    assert.equal(csvField('\tcmd'), "'\tcmd");
    assert.equal(csvField('\rcmd'), '"\'\rcmd"');
    assert.equal(csvField('=HYPERLINK("http://example.org","click")'), '"\'=HYPERLINK(""http://example.org"",""click"")"');
    assert.equal(csvField('-'), "'-");
    assert.equal(csvField('-1+1'), "'-1+1");

    assert.equal(csvField('-83.045200'), '-83.045200');
    assert.equal(csvField('+12'), '+12');
    assert.equal(csvField('-1e-7'), '-1e-7');
    assert.equal(csvField(-5), '-5');
    assert.equal(csvField('a=b'), 'a=b', 'only the first character matters');
    assert.equal(csvField('e-mail @ lab'), 'e-mail @ lab');
});

test('a CSV file starts with a UTF-8 byte-order mark and ends every line with CRLF', () => {
    const csv = toCsv(['id', 'note, with comma', '=header'], [[1, 'a', null], [2, 'two\nlines', '']]);
    assert.equal(csv, '\uFEFFid,"note, with comma",\'=header\r\n1,a,\r\n2,"two\nlines",\r\n');
    assert.deepEqual([...Buffer.from(csv, 'utf8').subarray(0, 3)], [0xEF, 0xBB, 0xBF]);
    assert.equal(toCsv(['only'], []), '\uFEFFonly\r\n', 'an empty table still has its header');
});

// ---------------------------------------------------------------------------
// Sheet names
// ---------------------------------------------------------------------------

test('sheet names lose the characters Excel forbids and stop at 31 characters', () => {
    assert.equal(sanitizeSheetName('SampleDetails'), 'SampleDetails');
    assert.equal(sanitizeSheetName('LocType_Env-Indoor_Ref'), 'LocType_Env-Indoor_Ref', 'a hyphen is allowed');
    assert.equal(sanitizeSheetName('MediaType_WithinLitterWaterSoil_Ref'), 'MediaType_WithinLitterWaterSoil');
    assert.equal(sanitizeSheetName('MediaType_WithinLitterWaterSoil_Ref').length, 31);
    assert.equal(sanitizeSheetName('a\\b/c?d*e[f]g:h'), 'abcdefgh');
    assert.equal(sanitizeSheetName("'quoted'"), 'quoted');
    assert.equal(sanitizeSheetName("it's fine"), "it's fine", 'an apostrophe inside is allowed');
    assert.equal(sanitizeSheetName('  spaced  '), 'spaced');
    assert.equal(sanitizeSheetName(''), 'Sheet');
    assert.equal(sanitizeSheetName('[]:*?/\\'), 'Sheet');
    assert.equal(sanitizeSheetName('History'), 'History_', 'Excel keeps that name for itself');
    assert.equal(sanitizeSheetName(`${'x'.repeat(30)}'tail`), 'x'.repeat(30), 'no apostrophe left at the cut');
    assert.equal(sanitizeSheetName(`${'x'.repeat(30)}😀`), 'x'.repeat(30), 'a character is never cut in half');
    assert.equal(sanitizeSheetName('表'.repeat(40)), '表'.repeat(31));
});

test('sheet names are unique, whatever the case, and still at most 31 characters', () => {
    assert.deepEqual(uniqueSheetNames(['Samples', 'samples', 'SAMPLES']), ['Samples', 'samples_2', 'SAMPLES_3']);
    const long = 'MediaType_WithinLitterWaterSoil';
    const names = uniqueSheetNames([`${long}_Ref`, `${long}_Old`, 'a:b', 'ab']);
    assert.deepEqual(names, [long, 'MediaType_WithinLitterWaterSo_2', 'ab', 'ab_2']);
    for (const name of names) assert.ok(name.length <= 31);
    assert.equal(new Set(names.map(name => name.toLowerCase())).size, names.length);
});

test('column letters follow Excel', () => {
    assert.deepEqual([0, 1, 25, 26, 27, 51, 52, 701, 702, 16383].map(columnLetters), ['A', 'B', 'Z', 'AA', 'AB', 'AZ', 'BA', 'ZZ', 'AAA', 'XFD']);
});

// ---------------------------------------------------------------------------
// The xlsx container
// ---------------------------------------------------------------------------

test('CRC-32 matches the published check value, with and without zlib.crc32', () => {
    const check = Buffer.from('123456789');
    assert.equal(crc32(check), 0xCBF43926);
    assert.equal(crc32Fallback(check), 0xCBF43926);
    assert.equal(independentCrc32(check), 0xCBF43926);
    assert.equal(crc32Fallback(Buffer.alloc(0)), 0);
    const mixed = Buffer.from('μ-plastics \u0000\uFFFF 😀'.repeat(50));
    assert.equal(crc32(mixed), crc32Fallback(mixed));
});

test('a zip written by createZip unpacks to the same bytes, with the right CRCs', () => {
    const big = 'row,'.repeat(50000);
    const zip = createZip([['a.txt', 'hello'], ['dir/b.xml', big], ['empty.txt', '']], new Date(2026, 11, 20, 14, 3, 22));
    const entries = readZip(zip);
    assert.deepEqual([...entries.keys()], ['a.txt', 'dir/b.xml', 'empty.txt']);
    assert.equal(entries.get('a.txt'), 'hello');
    assert.equal(entries.get('dir/b.xml'), big);
    assert.equal(entries.get('empty.txt'), '');
    assert.ok(zip.length < big.length / 10, 'the data is deflated');
    assert.deepEqual([...zip.subarray(0, 4)], [0x50, 0x4B, 0x03, 0x04]);
});

test('a workbook has the parts Excel needs, and every part is well-formed XML', () => {
    const { buffer, sheetNames, truncatedCells } = buildXlsx([
        { name: 'First', columns: [{ header: 'id', type: 'number' }, { header: 'name', type: 'text' }], rows: [[1, 'one'], [2, null]] },
        { name: 'Second', columns: [{ header: 'x', type: 'text' }], rows: [] }
    ], { modified: new Date(2026, 11, 20, 14, 3, 22) });
    assert.deepEqual(sheetNames, ['First', 'Second']);
    assert.equal(truncatedCells, 0);

    const parts = readZip(buffer);
    assert.deepEqual([...parts.keys()], [
        '[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/sharedStrings.xml',
        'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml'
    ]);
    for (const [name, xml] of parts) assertWellFormedXml(xml, name);

    const types = parts.get('[Content_Types].xml');
    for (const partName of ['/xl/workbook.xml', '/xl/styles.xml', '/xl/sharedStrings.xml', '/xl/worksheets/sheet1.xml', '/xl/worksheets/sheet2.xml']) {
        assert.ok(types.includes(`PartName="${partName}"`), partName);
    }
    assert.match(parts.get('_rels/.rels'), /officeDocument" Target="xl\/workbook\.xml"/);
    assert.match(parts.get('xl/workbook.xml'), /<sheets><sheet name="First" sheetId="1" r:id="rId1"\/><sheet name="Second" sheetId="2" r:id="rId2"\/><\/sheets>/);
    const relationships = parts.get('xl/_rels/workbook.xml.rels');
    assert.match(relationships, /Id="rId1" Type="[^"]+\/worksheet" Target="worksheets\/sheet1\.xml"/);
    assert.match(relationships, /Id="rId2" Type="[^"]+\/worksheet" Target="worksheets\/sheet2\.xml"/);
    assert.match(relationships, /Id="rId3" Type="[^"]+\/styles" Target="styles\.xml"/);
    assert.match(relationships, /Id="rId4" Type="[^"]+\/sharedStrings" Target="sharedStrings\.xml"/);
    assert.match(parts.get('xl/styles.xml'), /<font><b\/>/);
    assert.match(parts.get('xl/styles.xml'), /<cellXfs count="4">(<xf [^>]*\/>){2}(<xf [^>]*><alignment vertical="top" wrapText="1"\/><\/xf>){2}<\/cellXfs>/);
    assert.match(parts.get('xl/sharedStrings.xml'), /<sst [^>]*count="4" uniqueCount="4">/);

    const first = parts.get('xl/worksheets/sheet1.xml');
    // The order of these elements is fixed by the file format.
    const order = ['<dimension ', '<sheetViews>', '<sheetFormatPr ', '<cols>', '<sheetData>'].map(element => first.indexOf(element));
    assert.ok(order.every(position => position > 0));
    assert.deepEqual(order, [...order].sort((a, b) => a - b));
    assert.match(first, /<dimension ref="A1:B3"\/>/);
    assert.match(first, /<sheetView tabSelected="1" workbookViewId="0">/);
    assert.doesNotMatch(parts.get('xl/worksheets/sheet2.xml'), /tabSelected/);
    assert.match(parts.get('xl/worksheets/sheet2.xml'), /<dimension ref="A1"\/>/);
});

test('the header row is bold and frozen; numbers are number cells, text is shared strings, NULL is no cell', () => {
    const { buffer } = buildXlsx([{
        name: 'Data',
        columns: [{ header: 'id', type: 'number' }, { header: 'amount', type: 'number' }, { header: 'when', type: 'text' }, { header: 'note', type: 'text' }],
        rows: [[1, '12.500000', '2026-11-07', 'repeat'], [2, null, '2026-11-08', 'repeat'], [3, '-0.250000', null, '']],
        freezeColumns: 1
    }, {
        name: 'Plain',
        columns: [{ header: 'only', type: 'text' }],
        rows: [['x']]
    }]);
    const workbook = readWorkbook(buffer);
    const data = workbook.sheets.get('Data');

    for (const reference of ['A1', 'B1', 'C1', 'D1']) {
        assert.equal(data.cells.get(reference).bold, true, reference);
        assert.equal(data.cells.get(reference).isText, true);
    }
    assert.deepEqual(data.header, ['id', 'amount', 'when', 'note']);
    assert.match(data.xml, /<pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"\/>/);
    assert.match(workbook.sheets.get('Plain').xml, /<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"\/>/);

    assert.deepEqual(data.cells.get('B2'), { value: 12.5, isText: false, bold: false, raw: '12.5' });
    assert.deepEqual(data.cells.get('B4'), { value: -0.25, isText: false, bold: false, raw: '-0.25' });
    assert.deepEqual(data.cells.get('C2'), { value: '2026-11-07', isText: true, bold: false, raw: String(workbook.strings.indexOf('2026-11-07')) });
    assert.ok(!data.cells.has('B3'), 'NULL leaves no cell');
    assert.ok(!data.cells.has('C4'));
    assert.ok(!data.cells.has('D4'), 'an empty string leaves no cell either');
    assert.equal(data.cells.get('D2').raw, data.cells.get('D3').raw, 'equal text is stored once');
    assert.equal(workbook.strings.filter(text => text === 'repeat').length, 1);
    assert.match(data.xml, /<row r="4"><c r="A4"><v>3<\/v><\/c><c r="B4"><v>-0\.25<\/v><\/c><\/row>/);
});

test('text survives the trip into XML: markup, line breaks, control characters, emoji', () => {
    assert.equal(toXlsxText('a & b < c > d "e"'), 'a &amp; b &lt; c &gt; d &quot;e&quot;');
    assert.equal(toXlsxText('one\r\ntwo\rthree\nfour'), 'one\ntwo\nthree\nfour');
    assert.equal(toXlsxText('bell\u0007 nul\u0000 esc\u001B'), 'bell_x0007_ nul_x0000_ esc_x001B_');
    assert.equal(toXlsxText('literal _x000D_ stays'), 'literal _x005F_x000D_ stays');
    assert.equal(toXlsxText('tab\there'), 'tab\there');
    assert.equal(toXlsxText('ok 😀 μm'), 'ok 😀 μm');
    assert.equal(toXlsxText('lone \uD83D surrogate \uDE00 halves'), 'lone \uFFFD surrogate \uFFFD halves');
    assert.equal(toXlsxText('\uFFFE'), '_xFFFE_');

    const nasty = ['<script>alert("x")</script> & co', 'line one\r\nline two', 'bell\u0007', '  spaces kept  ', '😀 μm 表', '=1+1', "it's"];
    const workbook = readWorkbook(buildXlsx([{ name: 'A&B <"x">', columns: [{ header: 'h<&>"', type: 'text' }], rows: nasty.map(text => [text]) }]).buffer);
    assert.deepEqual(workbook.sheetNames, ['A&B <"x">']);
    const sheet = workbook.sheets.get('A&B <"x">');
    assert.deepEqual(sheet.header, ['h<&>"']);
    assert.deepEqual(sheet.records.map(row => row['h<&>"']), [
        '<script>alert("x")</script> & co', 'line one\nline two', 'bell_x0007_', '  spaces kept  ', '😀 μm 表', '=1+1', "it's"
    ]);
    assert.equal(sheet.cells.get('A7').isText, true, 'a formula-looking value is plain text in a workbook');
    assert.doesNotMatch(sheet.xml, /<f>/, 'the export never writes a formula');
});

test('a cell longer than Excel allows is cut and counted', () => {
    const long = 'x'.repeat(40000);
    const { buffer, truncatedCells } = buildXlsx([{ name: 'Long', columns: [{ header: 'text', type: 'text' }], rows: [[long], ['short'], [`${'y'.repeat(32766)}😀`]] }]);
    assert.equal(truncatedCells, 2);
    const records = readWorkbook(buffer).sheets.get('Long').records;
    assert.equal(records[0].text.length, 32767);
    assert.equal(records[1].text, 'short');
    assert.equal(records[2].text, 'y'.repeat(32766), 'the cut does not leave half a character');
});

test('wide sheets get letters beyond Z, and a sheet too large for Excel is refused', () => {
    const columns = Array.from({ length: 30 }, (unused, index) => ({ header: `c${index}`, type: 'number' }));
    const workbook = readWorkbook(buildXlsx([{ name: 'Wide', columns, rows: [columns.map((unused, index) => index)] }]).buffer);
    assert.equal(workbook.sheets.get('Wide').cells.get('AD2').value, 29);
    assert.match(workbook.sheets.get('Wide').xml, /<dimension ref="A1:AD2"\/>/);

    assert.throws(
        () => buildXlsx([{ name: 'TooWide', columns: Array.from({ length: 16385 }, (unused, index) => ({ header: `c${index}`, type: 'text' })), rows: [] }]),
        /Sheet TooWide has 16385 columns/
    );
    assert.throws(() => buildXlsx([]), /at least one sheet/);
});

test('the same data and the same time give the same bytes', async () => {
    const run = async () => {
        const collected = await collectExport({ connection: fakeConnection().connection, databaseName: 'sweetlab_test', exportedAt: new Date(2026, 11, 20, 14, 3, 22) });
        return buildXlsx(collected.sheets, { modified: collected.exportedAt }).buffer;
    };
    assert.ok((await run()).equals(await run()));
});

// ---------------------------------------------------------------------------
// The workbook as a whole
// ---------------------------------------------------------------------------

test('the workbook holds README, Samples, the seven detail sheets, then one sheet per table', async t => {
    const { outDir, result } = await exportToDirectory(t);
    const files = fs.readdirSync(outDir);
    assert.deepEqual(files, ['sweetlab_test_export_20261220_140322.xlsx']);
    assert.equal(result.files[0].path, path.join(outDir, files[0]));

    const workbook = readWorkbook(fs.readFileSync(path.join(outDir, files[0])));
    assert.deepEqual(workbook.sheetNames, [
        'README', 'Samples', 'Polymers', 'Colors', 'Shapes', 'Textures', 'Sizes', 'Opacity', 'Purposes',
        'Location', 'DataSourceReference', 'SamplingEvent', 'SampleDetails', 'MicroplasticsInSample', 'FragmentsInSample',
        'MicroplasticsPolymerDetails', 'MicroplasticsColorDetails', 'MicroplasticsFormDetails', 'MicroplasticsOpacityDetails', 'MicroplasticsSizeDetails',
        'FragmentsPolymerDetails', 'FragmentsColorDetails', 'FragmentsFormDetails', 'FragmentsOpacityDetails', 'FragmentsPurposes', 'RamanDetails',
        'MicroplasticsDensityDetails',
        'ColorType_Ref', 'DataSourceTypeReference', 'Form_Ref', 'LocType_Env-Indoor_Ref', 'MediaType_WithinLitterWaterSoil', 'Methods_Ref',
        'Opacity_Ref', 'PolymerType_Ref', 'Purpose_Ref', 'SizeClass_Ref', 'Units_Ref', 'WaterEnvType_Ref', 'WeatherType_Ref'
    ]);
    for (const name of workbook.sheetNames) assert.ok(name.length <= 31, name);
    for (const account of ACCOUNT_TABLES) assert.ok(!workbook.sheetNames.includes(account), account);
});

test('a table sheet has every column of the table, in the table\'s order, read from the catalogue', async t => {
    const { outDir, database } = await exportToDirectory(t);
    const workbook = readWorkbook(fs.readFileSync(path.join(outDir, fs.readdirSync(outDir)[0])));

    for (const tableName of ['Location', 'SampleDetails', 'MicroplasticsDensityDetails', 'Units_Ref', 'LocType_Env-Indoor_Ref']) {
        const sheet = workbook.sheets.get(tableName);
        assert.deepEqual(sheet.header, database.tables[tableName].columns.map(column => column.name), tableName);
        assert.equal(sheet.records.length, database.tables[tableName].rows.length, tableName);
    }
    assert.ok(workbook.sheets.get('SampleDetails').header.includes('FieldAddedLater'), 'a column the script has never heard of');

    const location = workbook.sheets.get('Location');
    assert.deepEqual(location.records[0], {
        Loc_UniqueID: 139, UserLocID_txt: 'DR-1', LocationName: 'Detroit River at Belle Isle', Location_Desc: 'North shore', Env_Indoor_SelectID: 1,
        Lat_DecimalDegree: 42.34, Long_DecimalDegree: -82.985, City: 'Detroit', ZipCode: 48207, DateCreated: '2026-11-07 10:00:00', UserCreated: 'C01'
    });
    assert.equal(location.cells.get('F2').isText, false, 'a DECIMAL is a number cell');
    assert.equal(location.cells.get('J2').isText, true, 'a date is a text cell');
    assert.equal(location.cells.get('K2').isText, true);
    assert.equal(location.records[2].Lat_DecimalDegree, null);
    assert.equal(location.records[1].Location_Desc, '=HYPERLINK("http://example.org","click")', 'kept as text, not turned into a formula');
    assert.equal(workbook.sheets.get('MicroplasticsPolymerDetails').records[0].Percentage, 40);
    assert.equal(workbook.sheets.get('MicroplasticsDensityDetails').records[0].Extra, '{"method":"float","it\'s":true}');
    assert.equal(workbook.sheets.get('SizeClass_Ref').records[0].Size_Label, '100 μm - 1 mm');
});

test('Samples has one row per sample with the IDs first and every reference written out', async t => {
    const { outDir, log } = await exportToDirectory(t);
    const samples = readWorkbook(fs.readFileSync(path.join(outDir, fs.readdirSync(outDir)[0]))).sheets.get('Samples');

    assert.deepEqual(samples.header.slice(0, 8), [
        'SampleUniqueID', 'SamplingEventUniqueID', 'Loc_UniqueID', 'data_source_id', 'Micro_UniqueID', 'Fragment_UniqueID', 'Contributor', 'DateEntered'
    ]);
    assert.equal(new Set(samples.header).size, samples.header.length, 'no header twice');
    assert.equal(samples.records.length, 4);
    assert.match(samples.xml, /<pane xSplit="1" ySplit="1" topLeftCell="B2"/);

    const [first, second, third, fourth] = samples.records;
    const pick = (record, keys) => Object.fromEntries(keys.map(key => [key, record[key]]));

    assert.deepEqual(pick(first, samples.header.slice(0, 8)), {
        SampleUniqueID: 1, SamplingEventUniqueID: 1, Loc_UniqueID: 139, data_source_id: 1, Micro_UniqueID: 10, Fragment_UniqueID: 20,
        Contributor: 'C01', DateEntered: '2026-11-07 12:00:00'
    });
    assert.deepEqual(pick(first, ['LocationName', 'UserLocID_txt', 'LocationType', 'Lat_DecimalDegree', 'Long_DecimalDegree', 'City', 'ZipCode']), {
        LocationName: 'Detroit River at Belle Isle', UserLocID_txt: 'DR-1', LocationType: 'Environmental (Outdoors)',
        Lat_DecimalDegree: 42.34, Long_DecimalDegree: -82.985, City: 'Detroit', ZipCode: 48207
    });
    assert.deepEqual(pick(first, ['SamplingDate', 'SamplingEndDate', 'StartYear', 'StartMonth', 'StartDay', 'DeviceInstallationPeriod', 'SampleTime']), {
        SamplingDate: '2024-05-17', SamplingEndDate: null, StartYear: 2024, StartMonth: 5, StartDay: 17, DeviceInstallationPeriod: 'no', SampleTime: '09:30:00'
    });
    assert.deepEqual(pick(first, ['AirTemp_C', 'Weather_Current', 'Weather_Precedent24', 'AdditionalNotes']), {
        AirTemp_C: 18.5, Weather_Current: 'Sunny', Weather_Precedent24: 'Raining', AdditionalNotes: 'Calm day'
    }, 'the weather comes from the old column when the new one is empty');
    assert.deepEqual(pick(first, ['MediaType', 'MediaSubType', 'WaterEnvType', 'VolumeSampled', 'TotalSampleAmount', 'SampleUnit']), {
        MediaType: 'In Water', MediaSubType: 'freshwater', WaterEnvType: 'River', VolumeSampled: 12.5, TotalSampleAmount: 12.5, SampleUnit: 'L'
    });
    assert.deepEqual(pick(first, ['Micro5mmAndSmaller_Count', 'Mass_MP_Total', 'FragLargerThan5mm_Count', 'Mass_Debris_Total']), {
        Micro5mmAndSmaller_Count: 42, Mass_MP_Total: 0.0123, FragLargerThan5mm_Count: 5, Mass_Debris_Total: 1.5
    }, 'the count of the child row wins over the total on the sample, as in the application');
    assert.deepEqual(pick(first, ['Micro_Method_Count', 'Micro_Method_Polymer', 'Frag_Method_Polymer']), {
        Micro_Method_Count: null, Micro_Method_Polymer: 'Fourier Transform Infrared Spectroscopy', Frag_Method_Polymer: null
    });
    assert.deepEqual(pick(first, ['DataSourceType', 'PublicationStatus', 'authors_or_organization', 'publication_year', 'source_title', 'date_accessed']), {
        DataSourceType: 'Journal Article', PublicationStatus: 'Published', authors_or_organization: 'Smith, J.; Lee, K.', publication_year: 2021,
        source_title: 'Microplastics in the Detroit River', date_accessed: null
    });

    assert.deepEqual(pick(second, ['SampleUniqueID', 'Micro_UniqueID', 'Fragment_UniqueID', 'Contributor', 'LocationName', 'SamplingDate', 'SamplingEndDate', 'DeviceInstallationPeriod']), {
        SampleUniqueID: 2, Micro_UniqueID: null, Fragment_UniqueID: null, Contributor: 'C02', LocationName: 'Rouge River, site 2',
        SamplingDate: '2023-08', SamplingEndDate: '2023-09', DeviceInstallationPeriod: 'yes'
    });
    assert.deepEqual(pick(second, ['MediaType', 'SoilTexture', 'SoilTextureMethod', 'TotalSampleAmount', 'SampleUnit', 'DataSourceType', 'PublicationStatus', 'publication_year', 'date_accessed']), {
        MediaType: 'In Soil/Sediment', SoilTexture: 'Sandy loam', SoilTextureMethod: 'Soil texture by feel', TotalSampleAmount: 250, SampleUnit: 'g',
        DataSourceType: 'Research or Laboratory Data', PublicationStatus: 'Unpublished', publication_year: null, date_accessed: '2026-11-01'
    });
    assert.deepEqual(pick(second, ['Micro5mmAndSmaller_Count', 'FragLargerThan5mm_Count']), { Micro5mmAndSmaller_Count: null, FragLargerThan5mm_Count: null });

    assert.deepEqual(pick(third, ['SamplingDate', 'data_source_id', 'DataSourceType', 'PublicationStatus', 'Micro5mmAndSmaller_Count', 'Micro_Method_Count', 'Micro_Method_Polymer', 'Micro_Method_Polymer_Other']), {
        SamplingDate: '2022', data_source_id: null, DataSourceType: null, PublicationStatus: null, Micro5mmAndSmaller_Count: 7,
        Micro_Method_Count: 'Counted by eye', Micro_Method_Polymer: '77', Micro_Method_Polymer_Other: 'home-made method'
    }, 'the stored label, then the bare ID, when the reference row is missing');

    assert.deepEqual(pick(fourth, ['SampleUniqueID', 'SamplingEventUniqueID', 'Loc_UniqueID', 'LocationName', 'SamplingDate', 'MediaType']), {
        SampleUniqueID: 4, SamplingEventUniqueID: 99, Loc_UniqueID: null, LocationName: null, SamplingDate: null, MediaType: 'In Water'
    });

    const notes = log.lines.warn.join('\n');
    assert.match(notes, /1 sample\(s\) point at a sampling event that does not exist/);
    assert.match(notes, /1 sample\(s\) have more than one FragmentsInSample row/);
    assert.doesNotMatch(notes, /more than one MicroplasticsInSample row/);
});

test('a column added to the database later shows up on Samples without a change to the script', async t => {
    const { outDir, log } = await exportToDirectory(t);
    const samples = readWorkbook(fs.readFileSync(path.join(outDir, fs.readdirSync(outDir)[0]))).sheets.get('Samples');
    assert.equal(samples.header.at(-1), 'SampleDetails.FieldAddedLater');
    assert.deepEqual(samples.records.map(row => row['SampleDetails.FieldAddedLater']), ['x1', null, null, null]);
    assert.match(log.lines.warn.join('\n'), /added at the end of the Samples sheet: SampleDetails\.FieldAddedLater\./);

    // Deliberately absent: bookkeeping, IDs shown under another name, the old flat percentages.
    for (const header of samples.header) {
        assert.doesNotMatch(header, /PercentSize_|PercentColor_|PercentForm_|UserCreated|EnteredBy|PubSource_Legacy|DateCreated|SampleDetails_Num/, header);
    }
});

test('the Samples layout names each column once and only uses the six sample tables', () => {
    const headers = SAMPLE_SHEET_COLUMNS.map(column => column.header);
    assert.equal(new Set(headers).size, headers.length);
    for (const column of SAMPLE_SHEET_COLUMNS) {
        for (const [alias] of column.uses) assert.ok(['sample', 'event', 'location', 'source', 'micro', 'fragment'].includes(alias), column.header);
    }
    // Location, date, media, amount and unit, counts, methods, data source: in that order.
    const order = ['LocationName', 'SamplingDate', 'MediaType', 'TotalSampleAmount', 'SampleUnit', 'Micro5mmAndSmaller_Count', 'Micro_Method_Polymer', 'DataSourceType']
        .map(header => headers.indexOf(header));
    assert.ok(order.every(index => index > 0));
    assert.deepEqual(order, [...order].sort((a, b) => a - b));
});

test('Samples is built from what is there: a database without the optional tables still exports', () => {
    const column = (name, dataType = 'int') => ({ name, dataType, key: '' });
    const notes = [];
    const sheet = buildSamplesSheet([
        { name: 'SampleDetails', kind: 'data', columns: [column('SampleUniqueID'), column('SamplingEvent_Num'), column('MediaType_SelectID')], rows: [{ SampleUniqueID: 1, SamplingEvent_Num: 5, MediaType_SelectID: 3 }] }
    ], notes);
    assert.deepEqual(sheet.columns.map(entry => entry.header), ['SampleUniqueID', 'SamplingEventUniqueID', 'MediaType']);
    assert.deepEqual(sheet.rows, [[1, 5, '3']], 'an ID nobody can explain is shown as it is');
    assert.deepEqual(notes, []);

    assert.equal(buildSamplesSheet([], notes), null);
    assert.match(notes[0], /no SampleDetails table/);
});

test('the detail sheets have one row per sample and category, labels written out, in list order', async t => {
    const { outDir } = await exportToDirectory(t);
    const workbook = readWorkbook(fs.readFileSync(path.join(outDir, fs.readdirSync(outDir)[0])));

    const polymers = workbook.sheets.get('Polymers');
    assert.deepEqual(polymers.header, [
        'SampleUniqueID', 'Fraction', 'Polymer', 'PolymerName', 'PolymerOther_Desc', 'Percent', 'PercentMethod', 'ReferenceID',
        'Micro_UniqueID', 'Fragment_UniqueID', 'SourceTable', 'SourceRowID'
    ]);
    assert.deepEqual(polymers.records, [
        { SampleUniqueID: 1, Fraction: 'Microplastics', Polymer: 'PET', PolymerName: 'Polyethylene terephthalate', PolymerOther_Desc: null, Percent: 60,
            PercentMethod: 'Percent calculation based on item count', ReferenceID: 1, Micro_UniqueID: 10, Fragment_UniqueID: null,
            SourceTable: 'MicroplasticsPolymerDetails', SourceRowID: 101 },
        { SampleUniqueID: 1, Fraction: 'Microplastics', Polymer: 'OTHER', PolymerName: 'Other Polymer', PolymerOther_Desc: 'PTFE & <nylon>', Percent: 40,
            PercentMethod: 'Percent calculation based on item count', ReferenceID: 20, Micro_UniqueID: 10, Fragment_UniqueID: null,
            SourceTable: 'MicroplasticsPolymerDetails', SourceRowID: 100 },
        { SampleUniqueID: 1, Fraction: 'Fragments', Polymer: 'PP', PolymerName: 'Polypropylene', PolymerOther_Desc: null, Percent: 100,
            PercentMethod: 'Percent calculation based on dry mass', ReferenceID: 5, Micro_UniqueID: null, Fragment_UniqueID: 20,
            SourceTable: 'FragmentsPolymerDetails', SourceRowID: 200 },
        { SampleUniqueID: 1, Fraction: 'Fragments', Polymer: 'PLA', PolymerName: null, PolymerOther_Desc: null, Percent: 0,
            PercentMethod: 'by eye', ReferenceID: 9, Micro_UniqueID: null, Fragment_UniqueID: 20,
            SourceTable: 'FragmentsPolymerDetails', SourceRowID: 201 }
    ], 'PET before OTHER (list order); a retired polymer keeps the label stored with the row; 0 % is a number, not an empty cell');
    assert.equal(polymers.cells.get('F2').isText, false);
    assert.match(polymers.xml, /<pane xSplit="1" ySplit="1"/);

    const brief = name => workbook.sheets.get(name).records.map(row => [row.SampleUniqueID, row.Fraction, row[workbook.sheets.get(name).header[2]], row.Percent, row.SourceTable]);
    assert.deepEqual(brief('Colors'), [
        [1, 'Microplastics', 'Blue', 100, 'MicroplasticsColorDetails'],
        [1, 'Fragments', 'Black', 100, 'FragmentsColorDetails']
    ]);
    assert.deepEqual(brief('Shapes'), [[1, 'Microplastics', 'Fiber', 100, 'MicroplasticsFormDetails']], 'the texture row of the shared table is not a shape');
    assert.deepEqual(brief('Textures'), [
        [1, 'Microplastics', 'Film', 100, 'MicroplasticsFormDetails'],
        [1, 'Fragments', 'Other_Mixed', 100, 'FragmentsFormDetails']
    ], 'FragmentsFormDetails is the Textures list of the fragments on form page 5');
    assert.deepEqual(brief('Sizes'), [[1, 'Microplastics', '1 - 5 mm', 100, 'MicroplasticsSizeDetails']]);
    assert.deepEqual(brief('Opacity'), [
        [1, 'Microplastics', 'Transparent or clear', 100, 'MicroplasticsOpacityDetails'],
        [1, 'Fragments', 'Transparent or clear', 100, 'FragmentsOpacityDetails']
    ]);
    assert.deepEqual(brief('Purposes'), [
        [1, 'Fragments', 'Products for consuming Food/Beverages one time', 74.5, 'FragmentsPurposes'],
        [1, 'Fragments', 'Unknown purpose', 25.5, 'FragmentsPurposes']
    ]);

    assert.deepEqual(workbook.sheets.get('Sizes').header, ['SampleUniqueID', 'Fraction', 'SizeClass', 'Percent', 'PercentMethod', 'ReferenceID', 'Micro_UniqueID', 'SourceTable', 'SourceRowID']);
    assert.deepEqual(workbook.sheets.get('Purposes').header, ['SampleUniqueID', 'Fraction', 'Purpose', 'Percent', 'PercentMethod', 'ReferenceID', 'Fragment_UniqueID', 'SourceTable', 'SourceRowID']);
});

test('README gives the time, the database, the rows of every sheet and what was masked', async t => {
    const { outDir, database } = await exportToDirectory(t);
    const workbook = readWorkbook(fs.readFileSync(path.join(outDir, fs.readdirSync(outDir)[0])));
    const readme = workbook.sheets.get('README');
    const lines = readme.grid.map(row => [...(row || [])].map(cell => (cell ? cell.value : '')));
    const text = lines.map(row => row.join(' | ')).join('\n');

    assert.equal(lines[0][0], 'MicroPlastics Data Entry System: database export');
    assert.equal(readme.cells.get('A1').bold, true);
    assert.match(text, /Exported at \| 2026-12-20 14:03:22 \(UTC[+-]\d\d:\d\d\)/);
    assert.match(text, /Database \| sweetlab_test/);
    assert.match(text, /It only reads: nothing in the database was changed\./);
    assert.match(text, /Account data \| Never exported: users, password_reset_tokens, account_recovery_cooldowns, account_recovery_outbox, contact_submissions\./);
    assert.match(text, /Contributor codes \| SamplingEvent\.UserSamplingID, Location\.UserCreated, DataSourceReference\.EnteredBy, RamanDetails\.ReviewedBy hold a code/);
    assert.match(text, /3 account\(s\) appear/);
    assert.match(text, /Names \| Not exported: SamplingEvent\.SamplerNames/);
    assert.doesNotMatch(readme.xml, /<pane /, 'the README has no header row to freeze');

    // One line per sheet, with the number of rows as a number.
    const sheetLines = new Map(lines.filter(row => typeof row[2] === 'number').map(row => [row[0], row]));
    assert.deepEqual([...sheetLines.keys()], workbook.sheetNames.slice(1));
    assert.equal(sheetLines.get('Samples')[2], 4);
    assert.equal(sheetLines.get('Polymers')[2], 4);
    assert.equal(sheetLines.get('Sizes')[1], 'One row per sample and size class, with its percentage (from MicroplasticsSizeDetails)');
    assert.equal(sheetLines.get('Textures')[1], 'One row per sample and texture, with its percentage (from MicroplasticsFormDetails and FragmentsFormDetails)');
    for (const tableName of ['Location', 'SamplingEvent', 'SampleDetails', 'FragmentsPurposes', 'Units_Ref', 'Methods_Ref']) {
        assert.equal(sheetLines.get(tableName)[2], database.tables[tableName].rows.length, tableName);
        assert.equal(sheetLines.get(tableName)[2], workbook.sheets.get(tableName).records.length, tableName);
    }
    assert.match(sheetLines.get('MediaType_WithinLitterWaterSoil')[1], /^Table MediaType_WithinLitterWaterSoil_Ref\. /, 'a shortened sheet name is explained');
    assert.match(sheetLines.get('Units_Ref')[1], /^Reference list/);
    assert.match(text, /Polymers, Colors, Shapes, Textures, Sizes, Opacity, Purposes \| One row per sample and category/);

    // The README is meant to be read: its text wraps, and it is the only sheet that does.
    assert.match(readme.xml, /<c r="B2" t="s" s="2">/);
    assert.match(readme.xml, /<c r="A1" t="s" s="3">/);
    assert.doesNotMatch(workbook.sheets.get('Samples').xml, / s="[23]"/);
});

// ---------------------------------------------------------------------------
// CSV and SQL files
// ---------------------------------------------------------------------------

test('--format=csv writes one file per sheet and a README, all of them private', async t => {
    const { outDir, result } = await exportToDirectory(t, { formats: ['csv'] });
    assert.deepEqual(fs.readdirSync(outDir), ['sweetlab_test_export_20261220_140322_csv']);
    const directory = path.join(outDir, 'sweetlab_test_export_20261220_140322_csv');
    const files = fs.readdirSync(directory);
    assert.equal(result.files[0].path, directory);

    for (const expected of ['README.txt', 'Samples.csv', 'Polymers.csv', 'Purposes.csv', 'Location.csv', 'SampleDetails.csv', 'Units_Ref.csv',
        'LocType_Env-Indoor_Ref.csv', 'MediaType_WithinLitterWaterSoil_Ref.csv', 'MicroplasticsDensityDetails.csv']) {
        assert.ok(files.includes(expected), expected);
    }
    for (const forbidden of [...ACCOUNT_TABLES, 'audit_log', 'v_sample_overview']) assert.ok(!files.includes(`${forbidden}.csv`), forbidden);
    assert.equal(files.length, 8 + 18 + 13 + 1, 'Samples and seven detail sheets, 18 data tables, 13 reference lists, README');

    const location = fs.readFileSync(path.join(directory, 'Location.csv'), 'utf8');
    assert.deepEqual(location.split('\r\n'), [
        '\uFEFFLoc_UniqueID,UserLocID_txt,LocationName,Location_Desc,Env_Indoor_SelectID,Lat_DecimalDegree,Long_DecimalDegree,City,ZipCode,DateCreated,UserCreated',
        '139,DR-1,Detroit River at Belle Isle,North shore,1,42.340000,-82.985000,Detroit,48207,2026-11-07 10:00:00,C01',
        '140,,"Rouge River, site 2","\'=HYPERLINK(""http://example.org"",""click"")",1,42.300000,-83.150000,Dearborn,,2026-11-07 11:00:00,C02',
        '141,,Unused location,no samples,,,,,,2026-11-08 09:00:00,C03',
        ''
    ]);
    const events = fs.readFileSync(path.join(directory, 'SamplingEvent.csv'), 'utf8');
    assert.ok(events.includes(",'-5 C at night\r\n"), 'a note that starts with a minus sign cannot become a formula');
    assert.ok(!events.includes('SamplerNames'));

    const readme = fs.readFileSync(path.join(directory, 'README.txt'), 'utf8');
    assert.match(readme, /Database\tsweetlab_test/);
    assert.match(readme, /apostrophe in front/);
    assert.match(readme, /^Samples\.csv\tOne row per sample: .*\t4$/m, 'the README of the folder lists the files');
    assert.match(readme, /^MediaType_WithinLitterWaterSoil_Ref\.csv\tReference list, as stored in the database\t2$/m);
    assert.ok(!fs.readdirSync(outDir).some(name => name.endsWith('.part')), 'no temporary folder is left');

    if (process.platform !== 'win32') {
        assert.equal(fs.statSync(directory).mode & 0o777, 0o700);
        for (const file of files) assert.equal(fs.statSync(path.join(directory, file)).mode & 0o777, 0o600, file);
    }
});

test('--format=sql writes INSERT statements only, reference lists first', async t => {
    const { outDir } = await exportToDirectory(t, { formats: ['sql'] });
    assert.deepEqual(fs.readdirSync(outDir), ['sweetlab_test_export_20261220_140322.sql']);
    const sql = fs.readFileSync(path.join(outDir, 'sweetlab_test_export_20261220_140322.sql'), 'utf8');

    const lines = sql.split('\n').filter(line => line !== '' && !line.startsWith('--'));
    assert.ok(lines.length > 40);
    for (const line of lines) assert.match(line, /^(INSERT INTO `[^`]+` \(.+\) VALUES|\(.*\)[,;])$/, line);
    assert.doesNotMatch(lines.join('\n'), /\b(DROP|CREATE|ALTER|DELETE|UPDATE|TRUNCATE|USE)\b /);
    assert.doesNotMatch(sql, /^(SET|USE|DROP|CREATE)\b/m);

    const inserted = [...sql.matchAll(/^INSERT INTO `([^`]+)`/gm)].map(match => match[1]);
    assert.equal(inserted[0], 'ColorType_Ref');
    assert.ok(inserted.indexOf('Units_Ref') < inserted.indexOf('Location'), 'reference lists first');
    assert.ok(inserted.indexOf('Location') < inserted.indexOf('SamplingEvent'));
    assert.ok(inserted.indexOf('SamplingEvent') < inserted.indexOf('SampleDetails'));
    assert.ok(inserted.indexOf('SampleDetails') < inserted.indexOf('MicroplasticsInSample'));
    for (const forbidden of [...ACCOUNT_TABLES, 'audit_log', 'v_sample_overview']) assert.ok(!inserted.includes(forbidden), forbidden);

    assert.ok(sql.includes("(139, 'DR-1', 'Detroit River at Belle Isle', 'North shore', 1, '42.340000', '-82.985000', 'Detroit', 48207, '2026-11-07 10:00:00', 'C01')"));
    assert.ok(sql.includes("'Smith, J., & Lee, K. (2021). \\\"Microplastics\\\". J. Great Lakes Res.'"), 'values are escaped by the driver');
    assert.ok(sql.includes('(141, NULL, '), 'NULL stays NULL');
    assert.ok(sql.includes(`(1, 10, '1.380000', '{\\"method\\":\\"float\\",\\"it\\'s\\":true}')`), 'a JSON value is one quoted text, not key = value pairs');
    assert.ok(!lines.join('\n').includes('SamplerNames'), 'no statement carries the name column');
    assert.match(sql, /^-- Data of sweetlab_test: INSERT statements only \(no DROP, no CREATE\)\./);
    assert.match(sql, /--   left out: SamplingEvent\.SamplerNames/);
    assert.match(sql, /-- audit_log|-- Location: 3 row\(s\)/);

    if (process.platform !== 'win32') {
        assert.equal(fs.statSync(path.join(outDir, 'sweetlab_test_export_20261220_140322.sql')).mode & 0o777, 0o600);
    }
});

test('--format=all writes the three of them; an existing file is never overwritten', async t => {
    const first = await exportToDirectory(t, { formats: ['xlsx', 'csv', 'sql'] });
    assert.deepEqual(fs.readdirSync(first.outDir).sort(), [
        'sweetlab_test_export_20261220_140322.sql', 'sweetlab_test_export_20261220_140322.xlsx', 'sweetlab_test_export_20261220_140322_csv'
    ]);
    assert.deepEqual(first.result.files.map(file => file.format), ['xlsx', 'csv', 'sql']);
    if (process.platform !== 'win32') {
        assert.equal(fs.statSync(path.join(first.outDir, 'sweetlab_test_export_20261220_140322.xlsx')).mode & 0o777, 0o600);
    }

    const before = fs.readFileSync(path.join(first.outDir, 'sweetlab_test_export_20261220_140322.xlsx'));
    await assert.rejects(
        exportDatabase({
            connection: fakeConnection().connection, databaseName: 'sweetlab_test', formats: ['xlsx'], outDir: first.outDir,
            now: new Date(2026, 11, 20, 14, 3, 22), log: silentLog()
        }),
        /already exists; nothing was overwritten/
    );
    assert.ok(before.equals(fs.readFileSync(path.join(first.outDir, 'sweetlab_test_export_20261220_140322.xlsx'))));
    assert.ok(!fs.readdirSync(first.outDir).some(name => name.endsWith('.part')));
});

test('an empty database still gives a workbook with headers', async t => {
    const database = buildDatabase();
    for (const table of Object.values(database.tables)) table.rows = [];
    const { outDir, result } = await exportToDirectory(t, { fake: { database }, formats: ['xlsx', 'csv', 'sql'] });
    const workbook = readWorkbook(fs.readFileSync(path.join(outDir, fs.readdirSync(outDir).find(name => name.endsWith('.xlsx')))));
    assert.equal(workbook.sheets.get('Samples').records.length, 0);
    assert.equal(workbook.sheets.get('Samples').header[0], 'SampleUniqueID');
    assert.equal(workbook.sheets.get('Polymers').records.length, 0);
    assert.equal(result.contributorCount, 0);
    const sql = fs.readFileSync(path.join(outDir, fs.readdirSync(outDir).find(name => name.endsWith('.sql'))), 'utf8');
    assert.doesNotMatch(sql, /^INSERT/m);
    assert.match(sql, /-- SampleDetails: 0 row\(s\)/);
});

// ---------------------------------------------------------------------------
// The repository must never hold an export
// ---------------------------------------------------------------------------

test('exports/ is ignored by git and by docker, and so are the database backups', () => {
    const lines = name => fs.readFileSync(path.join(projectRoot, name), 'utf8').split(/\r?\n/).map(line => line.trim());
    assert.ok(lines('.gitignore').includes('exports/'), '.gitignore');
    assert.ok(lines('.dockerignore').includes('exports/'), '.dockerignore');
    assert.ok(lines('.dockerignore').includes('db/backups/'), '.dockerignore');
});

test('a folder inside the project other than exports/ is flagged', () => {
    assert.equal(isOutsideIgnoredFolder(DEFAULT_OUTPUT_DIRECTORY), false);
    assert.equal(isOutsideIgnoredFolder(path.join(projectRoot, 'exports', 'for-the-pi')), false);
    assert.equal(isOutsideIgnoredFolder(path.join(os.tmpdir(), 'anywhere-else')), false);
    assert.equal(isOutsideIgnoredFolder(path.join(projectRoot, 'docs')), true);
    assert.equal(isOutsideIgnoredFolder(path.join(projectRoot, 'exports-old')), true);
    assert.equal(isOutsideIgnoredFolder(projectRoot), true);
});

test('npm test runs this file', () => {
    const { scripts } = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
    assert.ok(scripts.test.split(' ').includes('test/export-database.test.js'));
});
