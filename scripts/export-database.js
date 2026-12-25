#!/usr/bin/env node
'use strict';

// Read-only export of the sample data, for people who want to look at the
// database in Excel instead of reading an SQL backup.
//
// Usage (from the project root; the database comes from .env):
//   node scripts/export-database.js                      # one .xlsx workbook in exports/
//   node scripts/export-database.js --format=csv         # one .csv file per sheet
//   node scripts/export-database.js --format=sql         # INSERT statements only
//   node scripts/export-database.js --format=all --out=/some/folder
//   node --env-file=.env.production scripts/export-database.js     # production
//
// What it does and does not do:
//   - It only reads. Everything runs in one READ ONLY transaction on a
//     consistent snapshot, and every statement it sends is a SELECT.
//   - Account tables (NEVER_EXPORT_TABLES) are never read. A table that is on
//     no list is reported and left out, so a new table cannot leak by accident.
//   - Account IDs are replaced by contributor codes (C01, C02 ...), and
//     SamplingEvent.SamplerNames is left out unless --include-names is given.
//   - The files hold research data: exports/ is git-ignored and every file is
//     written with mode 0600. Never commit them (the repository is public).
//
// This is not a backup. To save or restore the database use
// scripts/backup-database.js.
//
// Exit codes: 0 done, 1 failed while running, 2 wrong usage.

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const PROJECT_ROOT = path.join(__dirname, '..');
const DEFAULT_OUTPUT_DIRECTORY = path.join(PROJECT_ROOT, 'exports');
const FORMATS = ['xlsx', 'csv', 'sql'];

// ---------------------------------------------------------------------------
// Which tables are exported
// ---------------------------------------------------------------------------

// Account and support data. Never read, never exported, whatever the options.
const NEVER_EXPORT_TABLES = [
    'users',
    'password_reset_tokens',
    'account_recovery_cooldowns',
    'account_recovery_outbox',
    'contact_submissions'
];

// Sample data, parents first, so the sheets and the SQL file read top-down.
const SAMPLE_DATA_TABLES = [
    'Location',
    'DataSourceReference',
    'SamplingEvent',
    'SampleDetails',
    'MicroplasticsInSample',
    'FragmentsInSample',
    'MicroplasticsPolymerDetails',
    'MicroplasticsColorDetails',
    'MicroplasticsFormDetails',
    'MicroplasticsOpacityDetails',
    'MicroplasticsSizeDetails',
    'FragmentsPolymerDetails',
    'FragmentsColorDetails',
    'FragmentsFormDetails',
    'FragmentsOpacityDetails',
    'FragmentsPurposes',
    'RamanDetails'
];
// A detail table added later (Microplastics…Details, Fragments…Details) is
// sample data too.
const SAMPLE_DATA_PATTERNS = [/^Microplastics\w*Details$/i, /^Fragments\w*Details$/i];

// Reference lists: every table whose name ends in _Ref, and this one.
const REFERENCE_TABLES = ['DataSourceTypeReference'];
const REFERENCE_TABLE_PATTERN = /_Ref$/i;

// ---------------------------------------------------------------------------
// Privacy
// ---------------------------------------------------------------------------

const ACCOUNT_TABLE = 'users';

// Columns that hold users.User_UniqueID. Their values become contributor
// codes. Any other column with a foreign key to `users` is found at run time
// and treated the same way. The order decides who becomes C01.
const USER_ID_COLUMNS = [
    ['SamplingEvent', 'UserSamplingID'],
    ['Location', 'UserCreated'],
    ['DataSourceReference', 'EnteredBy']
];

// Free text that may name people. Not even selected without --include-names.
const NAME_COLUMNS = [
    ['SamplingEvent', 'SamplerNames']
];

// ---------------------------------------------------------------------------
// Limits of the file formats
// ---------------------------------------------------------------------------

const EXCEL_MAX_ROWS = 1048576;
const EXCEL_MAX_COLUMNS = 16384;
const EXCEL_MAX_CELL_CHARACTERS = 32767;
const EXCEL_MAX_SHEET_NAME = 31;
// Excel keeps 15 significant digits. A longer number stays text, unchanged.
const EXCEL_MAX_DIGITS = 15;
const SQL_INSERT_BATCH = 250;

class UsageError extends Error {}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

const lower = value => String(value).toLowerCase();

function isBlank(value) {
    return value === null || value === undefined || value === '';
}

function asText(value) {
    return Buffer.isBuffer(value) ? value.toString('utf8') : String(value);
}

function quoteIdentifier(value) {
    return `\`${String(value).replace(/`/g, '``')}\``;
}

function pad2(value) {
    return String(value).padStart(2, '0');
}

function timestampForFilename(date) {
    return `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}`
        + `_${pad2(date.getHours())}${pad2(date.getMinutes())}${pad2(date.getSeconds())}`;
}

// Local time with its UTC offset, e.g. "2026-12-20 14:03:22 (UTC-05:00)".
function formatLocalTimestamp(date) {
    const offsetMinutes = -date.getTimezoneOffset();
    const sign = offsetMinutes < 0 ? '-' : '+';
    const absolute = Math.abs(offsetMinutes);
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
        + ` ${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`
        + ` (UTC${sign}${pad2(Math.floor(absolute / 60))}:${pad2(absolute % 60)})`;
}

// A date of which only the year, or the year and month, may be known.
function formatPartialDate(year, month, day) {
    if (isBlank(year)) return null;
    let text = String(year).padStart(4, '0');
    if (isBlank(month)) return text;
    text += `-${pad2(month)}`;
    if (isBlank(day)) return text;
    return `${text}-${pad2(day)}`;
}

function firstPresent(...values) {
    for (const value of values) {
        if (!isBlank(value)) return value;
    }
    return null;
}

// ---------------------------------------------------------------------------
// Command line
// ---------------------------------------------------------------------------

const USAGE = `Usage: node scripts/export-database.js [options]

Writes the sample data and the reference lists to files that open in Excel.
It only reads: nothing in the database is changed. Account tables are never
exported, and account IDs are replaced by contributor codes (C01, C02 ...).

Options:
  --format=xlsx|csv|sql|all   xlsx (default)  one workbook
                              csv             one file per sheet
                              sql             INSERT statements only
                              all             the three of them
  --out=<directory>           where to write (default: exports/ in the project)
  --include-names             also export SamplingEvent.SamplerNames, the free
                              text of "Sample Description", which may name people
  --help                      show this text

The database comes from DB_HOST, DB_PORT, DB_USER, DB_PASS and DB_NAME (.env).
DB_NAME is required. For production:
  node --env-file=.env.production scripts/export-database.js

Exit codes: 0 done, 1 failed while running, 2 wrong usage.`;

function parseArgs(argv) {
    const options = { formats: ['xlsx'], outDir: null, includeNames: false, help: false };

    for (const arg of argv) {
        if (arg === '--help' || arg === '-h') {
            options.help = true;
        } else if (arg === '--include-names') {
            options.includeNames = true;
        } else if (arg.startsWith('--format=')) {
            const format = arg.slice('--format='.length).toLowerCase();
            if (format === 'all') {
                options.formats = [...FORMATS];
            } else if (FORMATS.includes(format)) {
                options.formats = [format];
            } else {
                throw new UsageError(`Unknown format "${arg.slice('--format='.length)}". Use xlsx, csv, sql or all.`);
            }
        } else if (arg.startsWith('--out=')) {
            const directory = arg.slice('--out='.length);
            if (!directory) {
                throw new UsageError('--out needs a directory, for example --out=exports');
            }
            options.outDir = path.resolve(process.cwd(), directory);
        } else if (arg === '--format' || arg === '--out') {
            throw new UsageError(`Write ${arg}=<value>, with an equals sign.`);
        } else {
            throw new UsageError(`Unknown option: ${arg}`);
        }
    }

    return options;
}

// ---------------------------------------------------------------------------
// Read-only access
// ---------------------------------------------------------------------------

const READ_ONLY_SETUP = [
    'SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ',
    'START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY'
];
const READ_ONLY_FINISH = ['COMMIT', 'ROLLBACK'];

// The one place a statement is checked before it goes to the server. The
// READ ONLY transaction is the server-side guard; this is the local one.
function assertReadOnlyStatement(sql) {
    const statement = String(sql).trim();
    if (READ_ONLY_SETUP.includes(statement) || READ_ONLY_FINISH.includes(statement)) {
        return statement;
    }
    if (!/^(SELECT|SHOW)\s/i.test(statement)
        || /\bINTO\s+(OUTFILE|DUMPFILE)\b|\bFOR\s+UPDATE\b|\bLOCK\s+IN\s+SHARE\s+MODE\b/i.test(statement)) {
        throw new Error(`Refusing to send a statement that is not a plain SELECT or SHOW: ${statement.slice(0, 80)}`);
    }
    return statement;
}

function createReadOnlyQuery(connection) {
    return (sql, params) => {
        const statement = assertReadOnlyStatement(sql);
        return params === undefined ? connection.query(statement) : connection.query(statement, params);
    };
}

// ---------------------------------------------------------------------------
// Tables: discover, choose, read
// ---------------------------------------------------------------------------

const NEVER_EXPORT = new Set(NEVER_EXPORT_TABLES.map(lower));
const SAMPLE_DATA_ORDER = new Map(SAMPLE_DATA_TABLES.map((name, index) => [lower(name), index]));
const REFERENCE_NAMES = new Set(REFERENCE_TABLES.map(lower));

function isSampleDataTable(name) {
    return SAMPLE_DATA_ORDER.has(lower(name)) || SAMPLE_DATA_PATTERNS.some(pattern => pattern.test(name));
}

function isReferenceTable(name) {
    return REFERENCE_NAMES.has(lower(name)) || REFERENCE_TABLE_PATTERN.test(name);
}

// Sorts every table of the database into exactly one group. Names are compared
// without regard to case, because some servers store them in lower case.
function classifyTables(tableRows) {
    const result = { data: [], reference: [], neverExported: [], notExported: [] };

    for (const row of tableRows) {
        const name = asText(row.TABLE_NAME);
        const type = asText(row.TABLE_TYPE || 'BASE TABLE');

        if (NEVER_EXPORT.has(lower(name))) {
            result.neverExported.push(name);
        } else if (type !== 'BASE TABLE') {
            result.notExported.push({ name, reason: `it is a ${type.toLowerCase()}, not a table` });
        } else if (isSampleDataTable(name)) {
            result.data.push(name);
        } else if (isReferenceTable(name)) {
            result.reference.push(name);
        } else {
            result.notExported.push({ name, reason: 'it is on none of the export lists' });
        }
    }

    const position = name => (SAMPLE_DATA_ORDER.has(lower(name)) ? SAMPLE_DATA_ORDER.get(lower(name)) : SAMPLE_DATA_TABLES.length);
    result.data.sort((a, b) => position(a) - position(b) || a.localeCompare(b));
    result.reference.sort((a, b) => a.localeCompare(b));
    return result;
}

async function readSchema(query, databaseName) {
    const [tableRows] = await query(
        'SELECT TABLE_NAME AS TABLE_NAME, TABLE_TYPE AS TABLE_TYPE'
        + ' FROM information_schema.TABLES'
        + ' WHERE TABLE_SCHEMA = ?'
        + ' ORDER BY TABLE_NAME',
        [databaseName]
    );
    const [columnRows] = await query(
        'SELECT TABLE_NAME AS TABLE_NAME, COLUMN_NAME AS COLUMN_NAME, DATA_TYPE AS DATA_TYPE, COLUMN_KEY AS COLUMN_KEY'
        + ' FROM information_schema.COLUMNS'
        + ' WHERE TABLE_SCHEMA = ?'
        + ' ORDER BY TABLE_NAME, ORDINAL_POSITION',
        [databaseName]
    );
    const [foreignKeyRows] = await query(
        'SELECT TABLE_NAME AS TABLE_NAME, COLUMN_NAME AS COLUMN_NAME, REFERENCED_TABLE_NAME AS REFERENCED_TABLE_NAME'
        + ' FROM information_schema.KEY_COLUMN_USAGE'
        + ' WHERE TABLE_SCHEMA = ? AND REFERENCED_TABLE_NAME IS NOT NULL'
        + ' ORDER BY TABLE_NAME, COLUMN_NAME',
        [databaseName]
    );

    const columnsByTable = new Map();
    for (const row of columnRows) {
        const key = lower(asText(row.TABLE_NAME));
        if (!columnsByTable.has(key)) columnsByTable.set(key, []);
        columnsByTable.get(key).push({
            name: asText(row.COLUMN_NAME),
            dataType: lower(asText(row.DATA_TYPE)),
            key: isBlank(row.COLUMN_KEY) ? '' : asText(row.COLUMN_KEY).toUpperCase()
        });
    }

    const foreignKeys = foreignKeyRows.map(row => ({
        table: asText(row.TABLE_NAME),
        column: asText(row.COLUMN_NAME),
        referencedTable: asText(row.REFERENCED_TABLE_NAME)
    }));

    return { tableRows, columnsByTable, foreignKeys };
}

// The rows of a sheet must come out in the same order every time: by the
// primary key, or the unique ID where a table has no primary key.
function orderColumnsFor(columns) {
    const primary = columns.filter(column => column.key === 'PRI');
    if (primary.length > 0) return primary.map(column => column.name);
    const unique = columns.find(column => column.key === 'UNI');
    return [(unique || columns[0]).name];
}

function columnSet(pairs) {
    const byTable = new Map();
    for (const [table, column] of pairs) {
        if (!byTable.has(lower(table))) byTable.set(lower(table), new Set());
        byTable.get(lower(table)).add(lower(column));
    }
    return byTable;
}

async function readTable(query, name, kind, columns, skippedColumns) {
    const selected = columns.filter(column => !skippedColumns.has(lower(column.name)));
    if (selected.length === 0) {
        throw new Error(`Table ${name} has no column left to export.`);
    }
    const [rows] = await query(
        `SELECT ${selected.map(column => quoteIdentifier(column.name)).join(', ')}`
        + ` FROM ${quoteIdentifier(name)}`
        + ` ORDER BY ${orderColumnsFor(selected).map(quoteIdentifier).join(', ')}`
    );
    return { name, kind, columns: selected.map(column => ({ ...column })), rows };
}

// ---------------------------------------------------------------------------
// Privacy: contributor codes instead of account IDs
// ---------------------------------------------------------------------------

function maskUserIds(tables, foreignKeys) {
    const targets = columnSet([
        ...USER_ID_COLUMNS,
        ...foreignKeys
            .filter(foreignKey => lower(foreignKey.referencedTable) === ACCOUNT_TABLE)
            .map(foreignKey => [foreignKey.table, foreignKey.column])
    ]);

    // Codes are numbered in the order the accounts first appear: sampling
    // events first, then locations, then data sources, then anything else.
    const priority = new Map(USER_ID_COLUMNS.map(([table], index) => [lower(table), index]));
    const ordered = tables
        .map((table, index) => ({ table, index }))
        .sort((a, b) => {
            const rankA = priority.has(lower(a.table.name)) ? priority.get(lower(a.table.name)) : USER_ID_COLUMNS.length;
            const rankB = priority.has(lower(b.table.name)) ? priority.get(lower(b.table.name)) : USER_ID_COLUMNS.length;
            return rankA - rankB || a.index - b.index;
        })
        .map(entry => entry.table);

    const codes = new Map();
    const codeFor = userId => {
        const key = String(userId);
        if (!codes.has(key)) codes.set(key, `C${pad2(codes.size + 1)}`);
        return codes.get(key);
    };

    const maskedColumns = [];
    for (const table of ordered) {
        const wanted = targets.get(lower(table.name));
        if (!wanted) continue;
        const columns = table.columns.filter(column => wanted.has(lower(column.name)));
        for (const row of table.rows) {
            for (const column of columns) {
                if (!isBlank(row[column.name])) row[column.name] = codeFor(row[column.name]);
            }
        }
        for (const column of columns) {
            column.dataType = 'varchar';
            maskedColumns.push(`${table.name}.${column.name}`);
        }
    }

    return { maskedColumns, contributorCount: codes.size };
}

// ---------------------------------------------------------------------------
// Cell values
// ---------------------------------------------------------------------------

const NUMERIC_TYPES = new Set([
    'tinyint', 'smallint', 'mediumint', 'int', 'integer', 'bigint',
    'decimal', 'numeric', 'float', 'double', 'real', 'year'
]);
const PLAIN_NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

function cellTypeOf(column) {
    return NUMERIC_TYPES.has(column.dataType) ? 'number' : 'text';
}

// What a value looks like as text, whatever the driver returned for it.
function valueToText(value) {
    if (typeof value === 'string') return value;
    if (typeof value === 'number' || typeof value === 'bigint' || typeof value === 'boolean') return String(value);
    if (Buffer.isBuffer(value)) return `0x${value.toString('hex')}`;
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : value.toISOString();
    return JSON.stringify(value);
}

// A number Excel can hold without changing it, or null when the value has to
// stay text (not a number, or more digits than Excel keeps).
function toExcelNumber(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    const text = typeof value === 'bigint' ? String(value) : value;
    if (typeof text !== 'string' || !PLAIN_NUMBER.test(text)) return null;
    const digits = text.replace(/[eE].*$/, '').replace(/[^0-9]/g, '').replace(/^0+/, '').replace(/0+$/, '');
    if (digits.length > EXCEL_MAX_DIGITS) return null;
    const number = Number(text);
    return Number.isFinite(number) ? number : null;
}

// The value of one worksheet cell: null (empty), a number, or text.
// type 'number' turns numeric text such as a DECIMAL into a number; 'text'
// keeps text as it is; without a type the JavaScript type decides.
function toXlsxCell(value, type) {
    if (value === null || value === undefined) return null;
    if (type === 'number' || (type !== 'text' && typeof value === 'number')) {
        const number = toExcelNumber(value);
        if (number !== null) return number;
    }
    return valueToText(value);
}

// ---------------------------------------------------------------------------
// The "Samples" sheet: one row per sample, IDs written out as text
// ---------------------------------------------------------------------------

function findTable(tables, name) {
    return tables.find(table => lower(table.name) === lower(name)) || null;
}

function hasColumn(table, column) {
    return Boolean(table) && table.columns.some(candidate => candidate.name === column);
}

const keyOf = value => (isBlank(value) ? null : String(value).trim());

function indexBy(table, column) {
    const index = new Map();
    if (!hasColumn(table, column)) return index;
    for (const row of table.rows) {
        const key = keyOf(row[column]);
        if (key !== null && !index.has(key)) index.set(key, row);
    }
    return index;
}

function groupBy(table, column) {
    const groups = new Map();
    if (!hasColumn(table, column)) return groups;
    for (const row of table.rows) {
        const key = keyOf(row[column]);
        if (key === null) continue;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(row);
    }
    return groups;
}

// Looks a reference ID up in a reference table and returns one of its columns.
function createReferenceLookup(tables) {
    const indexes = new Map();
    return (referenceTable, id, column) => {
        const table = findTable(tables, referenceTable);
        if (isBlank(id) || !hasColumn(table, column)) return null;
        if (!indexes.has(table.name)) {
            indexes.set(table.name, indexBy(table, orderColumnsFor(table.columns)[0]));
        }
        const row = indexes.get(table.name).get(keyOf(id));
        return row && !isBlank(row[column]) ? row[column] : null;
    };
}

// The six tables a sample row is put together from.
const SAMPLE_SOURCES = {
    sample: 'SampleDetails',
    event: 'SamplingEvent',
    location: 'Location',
    source: 'DataSourceReference',
    micro: 'MicroplasticsInSample',
    fragment: 'FragmentsInSample'
};

// A column copied as it is.
function copy(alias, column, header = column) {
    return {
        header,
        anchor: [alias, column],
        uses: [[alias, column]],
        value: context => (context[alias] ? context[alias][column] : null)
    };
}

// An ID column shown as the text it stands for. `snapshot` is a text column of
// the same row that keeps the label as it was when the row was entered; it is
// used when the reference row is gone. `orColumn` is a second ID column that
// is read when the first one is empty. When nothing can be found the bare ID
// is shown, unless `idWhenUnknown` is false.
function label(alias, column, header, referenceTable, referenceColumn, { snapshot, orColumn, idWhenUnknown = true } = {}) {
    return {
        header,
        type: 'text',
        anchor: [alias, column],
        uses: [[alias, column], ...(snapshot ? [[alias, snapshot]] : []), ...(orColumn ? [[alias, orColumn]] : [])],
        value: (context, lookup) => {
            const row = context[alias];
            if (!row) return null;
            const id = firstPresent(row[column], orColumn ? row[orColumn] : null);
            return firstPresent(
                lookup(referenceTable, id, referenceColumn),
                snapshot ? row[snapshot] : null,
                isBlank(id) || !idWhenUnknown ? null : String(id)
            );
        }
    };
}

function computed(header, type, uses, value) {
    return { header, type, anchor: uses[0], uses, value };
}

// The count the application shows: the child row's value when it has one, else
// the total stored on the sample.
function fragmentCountOf(fragment) {
    if (!fragment) return null;
    if (!isBlank(fragment.FragLargerThan5mm_Count)) return fragment.FragLargerThan5mm_Count;
    const known = fragment.PurposeKnown_Count;
    const unknown = fragment.PurposeUnknown_Count;
    if (isBlank(known) && isBlank(unknown)) return null;
    return (Number(known) || 0) + (Number(unknown) || 0);
}

const SAMPLE_SHEET_COLUMNS = [
    // IDs first: the same numbers are on every other sheet.
    copy('sample', 'SampleUniqueID'),
    copy('sample', 'SamplingEvent_Num', 'SamplingEventUniqueID'),
    copy('event', 'LocationID_Num', 'Loc_UniqueID'),
    copy('event', 'PublicationID_Num', 'data_source_id'),
    copy('micro', 'Micro_UniqueID'),
    copy('fragment', 'Fragment_UniqueID'),

    // Who entered the sample (a contributor code) and when.
    copy('event', 'UserSamplingID', 'Contributor'),
    copy('event', 'DateEntered'),

    // Location
    copy('location', 'LocationName'),
    copy('location', 'UserLocID_txt'),
    copy('location', 'Location_Desc'),
    label('location', 'Env_Indoor_SelectID', 'LocationType', 'LocType_Env-Indoor_Ref', 'LocType_Desc'),
    copy('location', 'Lat_DecimalDegree'),
    copy('location', 'Long_DecimalDegree'),
    copy('location', 'Area_acres'),
    copy('location', 'StreetAddress'),
    copy('location', 'City'),
    copy('location', 'State'),
    copy('location', 'Country'),
    copy('location', 'ZipCode'),
    copy('location', 'LocationType_Environment'),
    copy('location', 'LocationType_Indoor'),
    copy('location', 'LandUseCover'),

    // Date. Month and day are optional, so the date is text: 2024, 2024-05 or 2024-05-17.
    computed('SamplingDate', 'text', [['event', 'StartYear'], ['event', 'StartMonth'], ['event', 'StartDay']],
        ({ event }) => (event ? formatPartialDate(event.StartYear, event.StartMonth, event.StartDay) : null)),
    computed('SamplingEndDate', 'text', [['event', 'EndYear'], ['event', 'EndMonth'], ['event', 'EndDay']],
        ({ event }) => (event ? formatPartialDate(event.EndYear, event.EndMonth, event.EndDay) : null)),
    copy('event', 'StartYear'),
    copy('event', 'StartMonth'),
    copy('event', 'StartDay'),
    copy('event', 'EndYear'),
    copy('event', 'EndMonth'),
    copy('event', 'EndDay'),
    copy('event', 'DeviceInstallationPeriod'),
    copy('event', 'SampleTime'),
    copy('event', 'AirTemp_C'),
    label('event', 'Weather_Current', 'Weather_Current', 'WeatherType_Ref', 'WeatherType'),
    label('event', 'Weather_Precedent24', 'Weather_Precedent24', 'WeatherType_Ref', 'WeatherType', { orColumn: 'WeatherPrecedent24' }),
    copy('event', 'Rainfall_cm_Precedent24'),
    copy('event', 'SamplerNames'),
    copy('event', 'AdditionalNotes'),

    // Media
    label('sample', 'MediaType_SelectID', 'MediaType', 'MediaType_WithinLitterWaterSoil_Ref', 'MediaTypeOverall'),
    copy('sample', 'MediaSubType'),
    label('sample', 'WaterEnvType_SelectID', 'WaterEnvType', 'WaterEnvType_Ref', 'WaterEnv_Name'),
    copy('sample', 'WaterTypeOtherDescription'),
    copy('sample', 'SedimentTypeOtherDescription'),
    copy('sample', 'MixedMediaDescription'),
    copy('sample', 'MediaAdditionalNotes'),
    copy('sample', 'VolumeSampled'),
    copy('sample', 'WaterDepth'),
    copy('sample', 'SampleWaterDepth'),
    copy('sample', 'FlowVelocity'),
    copy('sample', 'SuspendedSolids'),
    copy('sample', 'Conductivity'),
    copy('sample', 'Turbidity'),
    copy('sample', 'DissolvedOxygen'),
    copy('sample', 'SoilTexture'),
    label('sample', 'Method_SoilTexture_Num', 'SoilTextureMethod', 'Methods_Ref', 'Method_Label'),
    copy('sample', 'SamplingDepth'),
    copy('sample', 'SoilDryWeight'),
    copy('sample', 'SoilOrganicMatter'),
    copy('sample', 'SoilSand'),
    copy('sample', 'SoilSilt'),
    copy('sample', 'SoilClay'),
    copy('sample', 'SoilMoisture_Percent'),
    copy('sample', 'SurfaceAreaSampled'),
    copy('sample', 'PermeableSurfaces'),
    copy('sample', 'ImpermeableSurfaces'),
    copy('sample', 'ReplicatesCount'),

    // Amount and unit
    copy('sample', 'TotalSampleAmount'),
    label('sample', 'SampleUnit_Num', 'SampleUnit', 'Units_Ref', 'Units_Code'),
    copy('sample', 'MicroplasticsSampleAmount'),
    label('sample', 'MicroplasticsSampleUnit_Num', 'MicroplasticsSampleUnit', 'Units_Ref', 'Units_Code'),
    copy('sample', 'FragmentsSampleAmount'),
    label('sample', 'FragmentsSampleUnit_Num', 'FragmentsSampleUnit', 'Units_Ref', 'Units_Code'),
    copy('sample', 'PackagingSampleAmount'),
    label('sample', 'PackagingSampleUnit_Num', 'PackagingSampleUnit', 'Units_Ref', 'Units_Code'),

    // Counts and masses
    computed('Micro5mmAndSmaller_Count', 'number', [['sample', 'Micro5mmAndSmaller_Count'], ['micro', 'Micro5mmAndSmaller_Count']],
        ({ sample, micro }) => firstPresent(micro ? micro.Micro5mmAndSmaller_Count : null, sample.Micro5mmAndSmaller_Count)),
    copy('micro', 'Mass_MP_Total'),
    computed('FragLargerThan5mm_Count', 'number', [
        ['sample', 'FragLargerThan5mm_Count'], ['fragment', 'FragLargerThan5mm_Count'],
        ['fragment', 'PurposeKnown_Count'], ['fragment', 'PurposeUnknown_Count']
    ], ({ sample, fragment }) => firstPresent(fragmentCountOf(fragment), sample.FragLargerThan5mm_Count)),
    copy('fragment', 'Mass_Debris_Total'),
    copy('fragment', 'PurposeKnown_Mass'),
    copy('fragment', 'PurposeUnknown_Mass'),

    // Methods
    label('micro', 'Method_Count_Num', 'Micro_Method_Count', 'Methods_Ref', 'Method_Label', { snapshot: 'Method_Count_Legacy' }),
    copy('micro', 'Method_Desc', 'Micro_Method_Desc'),
    label('micro', 'Method_Polymer_Num', 'Micro_Method_Polymer', 'Methods_Ref', 'Method_Label', { snapshot: 'Method_Polymer_Legacy' }),
    copy('micro', 'Method_Polymer_Other', 'Micro_Method_Polymer_Other'),
    label('fragment', 'Method_Count_Num', 'Frag_Method_Count', 'Methods_Ref', 'Method_Label', { snapshot: 'Method_Count_Legacy' }),
    copy('fragment', 'Method_Desc', 'Frag_Method_Desc'),
    label('fragment', 'Method_Polymer_Num', 'Frag_Method_Polymer', 'Methods_Ref', 'Method_Label', { snapshot: 'Method_Polymer_Legacy' }),
    copy('fragment', 'Method_Polymer_Other', 'Frag_Method_Polymer_Other'),

    // Data source
    label('source', 'source_type_id', 'DataSourceType', 'DataSourceTypeReference', 'source_type_name'),
    label('source', 'source_type_id', 'PublicationStatus', 'DataSourceTypeReference', 'publication_status', { idWhenUnknown: false }),
    copy('source', 'authors_or_organization'),
    copy('source', 'publication_year'),
    copy('source', 'source_title'),
    copy('source', 'journal_publisher_or_repository'),
    copy('source', 'source_identifier_or_url'),
    copy('source', 'project_or_collection_name'),
    copy('source', 'date_accessed'),
    copy('source', 'citation_text')
];

// Columns that are deliberately not on the Samples sheet: IDs it already
// shows under another name, bookkeeping columns, and the old whole-number
// percentage columns that repeat the detail sheets. They are all on the
// sheet of their own table. A column that is neither listed above nor here
// (one added to the database later) is appended to the Samples sheet as
// "Table.Column", so nothing has to be changed here for it to show up.
const SAMPLE_SHEET_LEFT_OUT = {
    sample: ['DateEntered'],
    event: ['SamplingEventUniqueID'],
    location: ['Loc_UniqueID', 'DateCreated', 'UserCreated'],
    source: ['data_source_id', 'PubSource_Legacy', 'EnteredBy', 'DateEntered'],
    micro: ['SampleDetails_Num', 'DateEntered', /^Percent(Size|Form|Color)_/i],
    fragment: ['SampleDetails_Num', 'DateEntered', /^Percent(Size|Form|Color)_/i]
};

function isLeftOutOfSamples(alias, column) {
    return (SAMPLE_SHEET_LEFT_OUT[alias] || []).some(rule => (rule instanceof RegExp ? rule.test(column) : rule === column));
}

function buildSamplesSheet(tables, notes) {
    const sources = {};
    for (const [alias, tableName] of Object.entries(SAMPLE_SOURCES)) {
        sources[alias] = findTable(tables, tableName);
    }
    if (!sources.sample) {
        notes.push('There is no SampleDetails table, so the Samples sheet was not made.');
        return null;
    }

    const has = ([alias, column]) => hasColumn(sources[alias], column);
    const typeOf = ([alias, column]) => cellTypeOf(sources[alias].columns.find(candidate => candidate.name === column));

    const columns = SAMPLE_SHEET_COLUMNS
        .filter(entry => has(entry.anchor))
        .map(entry => ({ header: entry.header, type: entry.type || typeOf(entry.anchor), value: entry.value, uses: entry.uses }));

    const used = new Set(columns.flatMap(entry => entry.uses.map(([alias, column]) => `${alias}.${column}`)));
    const added = [];
    for (const [alias, table] of Object.entries(sources)) {
        if (!table) continue;
        for (const column of table.columns) {
            if (used.has(`${alias}.${column.name}`) || isLeftOutOfSamples(alias, column.name)) continue;
            const header = `${table.name}.${column.name}`;
            added.push(header);
            columns.push({
                header,
                type: cellTypeOf(column),
                value: context => (context[alias] ? context[alias][column.name] : null)
            });
        }
    }
    if (added.length > 0) {
        notes.push(`Columns the script does not know yet were added at the end of the Samples sheet: ${added.join(', ')}.`);
    }

    const eventById = indexBy(sources.event, 'SamplingEventUniqueID');
    const locationById = indexBy(sources.location, 'Loc_UniqueID');
    const sourceById = indexBy(sources.source, 'data_source_id');
    const microBySample = groupBy(sources.micro, 'SampleDetails_Num');
    const fragmentBySample = groupBy(sources.fragment, 'SampleDetails_Num');
    const lookup = createReferenceLookup(tables);

    let withoutEvent = 0;
    let severalMicro = 0;
    let severalFragment = 0;

    const rows = sources.sample.rows.map(sample => {
        const event = eventById.get(keyOf(sample.SamplingEvent_Num)) || null;
        const micro = microBySample.get(keyOf(sample.SampleUniqueID)) || [];
        const fragment = fragmentBySample.get(keyOf(sample.SampleUniqueID)) || [];
        if (!event && sources.event) withoutEvent += 1;
        if (micro.length > 1) severalMicro += 1;
        if (fragment.length > 1) severalFragment += 1;

        const context = {
            sample,
            event,
            location: event ? locationById.get(keyOf(event.LocationID_Num)) || null : null,
            source: event ? sourceById.get(keyOf(event.PublicationID_Num)) || null : null,
            micro: micro[0] || null,
            fragment: fragment[0] || null
        };
        return columns.map(column => {
            const value = column.value(context, lookup);
            return value === undefined ? null : value;
        });
    });

    if (withoutEvent > 0) {
        notes.push(`${withoutEvent} sample(s) point at a sampling event that does not exist; their location, date and data source are empty on the Samples sheet.`);
    }
    if (severalMicro > 0) {
        notes.push(`${severalMicro} sample(s) have more than one MicroplasticsInSample row; the Samples sheet shows the first one, the MicroplasticsInSample sheet shows all.`);
    }
    if (severalFragment > 0) {
        notes.push(`${severalFragment} sample(s) have more than one FragmentsInSample row; the Samples sheet shows the first one, the FragmentsInSample sheet shows all.`);
    }

    return {
        name: 'Samples',
        description: 'One row per sample: location, date, media, amounts, counts, methods and data source, with every ID written out as text',
        columns: columns.map(column => ({ header: column.header, type: column.type })),
        rows,
        freezeColumns: 1
    };
}

// ---------------------------------------------------------------------------
// The detail sheets: one row per sample and category, with its percentage
// ---------------------------------------------------------------------------

// The two size groups a sample is described in.
const FRACTIONS = {
    Microplastics: { table: 'MicroplasticsInSample', idColumn: 'Micro_UniqueID' },
    Fragments: { table: 'FragmentsInSample', idColumn: 'Fragment_UniqueID' }
};

// Each source: [fraction, detail table, column pointing at the fraction row,
// reference ID column, label snapshot column, percentage column].
// The names are the ones routes/api.js uses (detailConfigs); on form page 5
// FragmentsFormDetails is the "Textures" list of the fragments.
const DETAIL_SHEETS = [
    {
        name: 'Polymers',
        label: 'Polymer',
        noun: 'polymer',
        reference: 'PolymerType_Ref',
        referenceLabel: 'Polymer_Code',
        referenceExtra: [['PolymerName', 'Polymer_FullName']],
        rowExtra: ['PolymerOther_Desc'],
        sources: [
            ['Microplastics', 'MicroplasticsPolymerDetails', 'MicroInSample_Num', 'PolymerID_Num', 'PolymerType_Legacy', 'Percentage'],
            ['Fragments', 'FragmentsPolymerDetails', 'FragInSample_Num', 'PolymerID_Num', 'PolymerType_Legacy', 'Percentage']
        ]
    },
    {
        name: 'Colors',
        label: 'Color',
        noun: 'color',
        reference: 'ColorType_Ref',
        referenceLabel: 'Color_Name',
        sources: [
            ['Microplastics', 'MicroplasticsColorDetails', 'MicroInSample_Num', 'MicroColor_Num', 'MicroColor_Legacy', 'MicroColorPercent'],
            ['Fragments', 'FragmentsColorDetails', 'FragInSample_Num', 'FragColor_Num', 'FragColor_Legacy', 'FragColorPercent']
        ]
    },
    {
        name: 'Shapes',
        label: 'Shape',
        noun: 'shape',
        reference: 'Form_Ref',
        referenceLabel: 'Form_Name',
        sources: [
            ['Microplastics', 'MicroplasticsFormDetails', 'MicroInSample_Num', 'MicroShape_Num', 'MicroShape_Legacy', 'MicroShape_Percent']
        ]
    },
    {
        name: 'Textures',
        label: 'Texture',
        noun: 'texture',
        reference: 'Form_Ref',
        referenceLabel: 'Form_Name',
        sources: [
            ['Microplastics', 'MicroplasticsFormDetails', 'MicroInSample_Num', 'MicroTexture_Num', 'MicroTexture_Legacy', 'MicroTexture_Percent'],
            ['Fragments', 'FragmentsFormDetails', 'FragInSample_Num', 'FragForm_Num', 'FragForm_Legacy', 'FragFormPercent']
        ]
    },
    {
        name: 'Sizes',
        label: 'SizeClass',
        noun: 'size class',
        reference: 'SizeClass_Ref',
        referenceLabel: 'Size_Label',
        sources: [
            ['Microplastics', 'MicroplasticsSizeDetails', 'MicroInSample_Num', 'MicroSize_Num', 'MicroSize_Legacy', 'MicroSizePercent']
        ]
    },
    {
        name: 'Opacity',
        label: 'Opacity',
        noun: 'opacity class',
        reference: 'Opacity_Ref',
        referenceLabel: 'Opacity_Label',
        sources: [
            ['Microplastics', 'MicroplasticsOpacityDetails', 'MicroInSample_Num', 'MicroOpacity_Num', 'MicroOpacity_Legacy', 'MicroOpacityPercent'],
            ['Fragments', 'FragmentsOpacityDetails', 'FragInSample_Num', 'FragOpacity_Num', 'FragOpacity_Legacy', 'FragOpacityPercent']
        ]
    },
    {
        name: 'Purposes',
        label: 'Purpose',
        noun: 'purpose',
        reference: 'Purpose_Ref',
        referenceLabel: 'Purpose_Name',
        sources: [
            ['Fragments', 'FragmentsPurposes', 'FragInSample_Num', 'Purpose_Num', 'Purpose_Legacy', 'Percent_Purpose']
        ]
    }
];

const numberOrInfinity = value => {
    const number = Number(value);
    return isBlank(value) || Number.isNaN(number) ? Infinity : number;
};

function buildDetailSheet(config, tables) {
    const lookup = createReferenceLookup(tables);
    const fractionNames = [...new Set(config.sources.map(source => source[0]))];
    const referenceExtra = config.referenceExtra || [];
    const rowExtra = config.rowExtra || [];
    const entries = [];
    let anySource = false;

    config.sources.forEach(([fractionName, tableName, parentColumn, referenceColumn, snapshotColumn, percentColumn], sourceIndex) => {
        const table = findTable(tables, tableName);
        if (!hasColumn(table, parentColumn) || !hasColumn(table, referenceColumn) || !hasColumn(table, percentColumn)) return;
        anySource = true;

        const fraction = FRACTIONS[fractionName];
        const parentById = indexBy(findTable(tables, fraction.table), fraction.idColumn);
        const idColumn = orderColumnsFor(table.columns)[0];

        for (const row of table.rows) {
            const referenceId = row[referenceColumn];
            const percent = row[percentColumn];
            // MicroplasticsFormDetails keeps shape rows and texture rows in one
            // table: a row with neither value belongs to the other sheet.
            if (isBlank(referenceId) && isBlank(percent)) continue;

            const parent = parentById.get(keyOf(row[parentColumn])) || null;
            const method = row.Method_PercentEstimate;
            const cells = [
                parent ? parent.SampleDetails_Num : null,
                fractionName,
                firstPresent(
                    lookup(config.reference, referenceId, config.referenceLabel),
                    hasColumn(table, snapshotColumn) ? row[snapshotColumn] : null,
                    isBlank(referenceId) ? null : String(referenceId)
                ),
                ...referenceExtra.map(([, column]) => lookup(config.reference, referenceId, column)),
                ...rowExtra.map(column => (hasColumn(table, column) ? row[column] : null)),
                percent,
                firstPresent(lookup('Methods_Ref', method, 'Method_Label'), method),
                referenceId,
                ...fractionNames.map(name => (name === fractionName ? row[parentColumn] : null)),
                table.name,
                row[idColumn]
            ];
            entries.push({
                cells,
                sort: [
                    numberOrInfinity(cells[0]),
                    sourceIndex,
                    numberOrInfinity(lookup(config.reference, referenceId, 'SortOrder')),
                    numberOrInfinity(row[idColumn])
                ]
            });
        }
    });

    if (!anySource) return null;

    entries.sort((a, b) => {
        for (let index = 0; index < a.sort.length; index += 1) {
            if (a.sort[index] !== b.sort[index]) return a.sort[index] < b.sort[index] ? -1 : 1;
        }
        return 0;
    });

    return {
        name: config.name,
        description: `One row per sample and ${config.noun}, with its percentage (from ${config.sources.map(source => source[1]).join(' and ')})`,
        columns: [
            { header: 'SampleUniqueID', type: 'number' },
            { header: 'Fraction', type: 'text' },
            { header: config.label, type: 'text' },
            ...referenceExtra.map(([header]) => ({ header, type: 'text' })),
            ...rowExtra.map(header => ({ header, type: 'text' })),
            { header: 'Percent', type: 'number' },
            { header: 'PercentMethod', type: 'text' },
            { header: 'ReferenceID', type: 'number' },
            ...fractionNames.map(name => ({ header: FRACTIONS[name].idColumn, type: 'number' })),
            { header: 'SourceTable', type: 'text' },
            { header: 'SourceRowID', type: 'number' }
        ],
        rows: entries.map(entry => entry.cells.map(value => (value === undefined ? null : value))),
        freezeColumns: 1
    };
}

function buildTableSheet(table) {
    return {
        name: table.name,
        table: table.name,
        description: table.kind === 'reference'
            ? 'Reference list, as stored in the database'
            : 'Database table, as stored in the database',
        columns: table.columns.map(column => ({ header: column.name, type: cellTypeOf(column) })),
        rows: table.rows.map(row => table.columns.map(column => (row[column.name] === undefined ? null : row[column.name]))),
        freezeColumns: 0
    };
}

// ---------------------------------------------------------------------------
// The README sheet
// ---------------------------------------------------------------------------

function buildReadmeSheet({ databaseName, exportedAt, includeNames, sheets, sheetNames, selection, masking, nameColumnsFound, notes }) {
    const rows = [];
    const boldRows = new Set();
    const heading = text => {
        if (rows.length > 0) rows.push([]);
        boldRows.add(rows.length);
        rows.push([text]);
    };

    heading('MicroPlastics Data Entry System: database export');
    rows.push(['Exported at', formatLocalTimestamp(exportedAt)]);
    rows.push(['Database', databaseName]);
    rows.push(['Made by', 'scripts/export-database.js. It only reads: nothing in the database was changed.']);
    rows.push(['Not a backup', 'Account tables are left out, so the database cannot be restored from this file.']);

    const detailNames = sheets.filter(sheet => DETAIL_SHEETS.some(config => config.name === sheet.name)).map(sheet => sheet.name);
    heading('How to read this file');
    rows.push(['Samples', 'Start here. One row per sample: location, date, media, amounts, counts, methods and data source, with every ID written out as text.']);
    if (detailNames.length > 0) {
        rows.push([detailNames.join(', '), 'One row per sample and category, with its percentage. The column Fraction tells microplastics (5 mm and smaller) from fragments (larger than 5 mm).']);
    }
    rows.push(['The other sheets', 'One sheet per database table, with the columns and values as they are stored. The sheets ending in _Ref are the lists behind the drop-down menus.']);
    rows.push(['IDs', 'SampleUniqueID is the number of a sample. Samples and the percentage sheets carry it. The table sheets are linked through the other ID columns at the start of Samples: SamplingEventUniqueID, Loc_UniqueID, data_source_id, Micro_UniqueID and Fragment_UniqueID.']);
    rows.push(['Empty cells', 'An empty cell means that nothing is stored (NULL). Dates are text, so Excel does not change them.']);

    heading('Privacy');
    rows.push(['Account data', `Never exported: ${NEVER_EXPORT_TABLES.join(', ')}.`]);
    rows.push([
        'Contributor codes',
        masking.maskedColumns.length > 0
            ? `${masking.maskedColumns.join(', ')} hold a code (C01, C02 ...) in place of the account ID. `
                + `One code is one account everywhere in this file; ${masking.contributorCount} account(s) appear. `
                + 'The codes belong to this file only: another export can number the same accounts differently.'
            : 'No column with an account ID was found.'
    ]);
    if (nameColumnsFound.length === 0) {
        rows.push(['Names', 'No name column was found.']);
    } else if (includeNames) {
        rows.push(['Names', `Exported because --include-names was given: ${nameColumnsFound.join(', ')} (the free text of "Sample Description", which may name people).`]);
    } else {
        rows.push(['Names', `Not exported: ${nameColumnsFound.join(', ')} (the free text of "Sample Description", which may name people). Run the script with --include-names to include it.`]);
    }

    heading('Sheets');
    boldRows.add(rows.length);
    rows.push(['Sheet', 'Content', 'Rows']);
    sheets.forEach((sheet, index) => {
        // A sheet name that had to be shortened or numbered no longer says which table it is.
        const named = !sheet.table || [sheet.table, `${sheet.table}.csv`].includes(sheetNames[index]);
        rows.push([sheetNames[index], named ? sheet.description : `Table ${sheet.table}. ${sheet.description}`, sheet.rows.length]);
    });

    heading('Not exported');
    for (const name of selection.neverExported) {
        rows.push([name, 'Account data: never exported.']);
    }
    for (const entry of selection.notExported) {
        rows.push([entry.name, `Not exported: ${entry.reason}.`]);
    }
    if (selection.neverExported.length + selection.notExported.length === 0) {
        rows.push(['(nothing)', 'Every table of the database is in this file.']);
    }

    if (notes.length > 0) {
        heading('Notes');
        for (const note of notes) rows.push(['Note', note]);
    }

    return {
        name: 'README',
        description: 'What this file is, what was left out, and how many rows each sheet has',
        columns: null,
        rows,
        boldRows,
        wrapText: true,
        columnWidths: [34, 100, 10],
        freezeColumns: 0
    };
}

// ---------------------------------------------------------------------------
// XLSX: a workbook is a zip archive of XML files
// ---------------------------------------------------------------------------

const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let index = 0; index < 256; index += 1) {
        let value = index;
        for (let bit = 0; bit < 8; bit += 1) {
            value = value & 1 ? 0xEDB88320 ^ (value >>> 1) : value >>> 1;
        }
        table[index] = value >>> 0;
    }
    return table;
})();

// For Node versions that have no zlib.crc32 (before 20.15 / 22.2).
function crc32Fallback(buffer) {
    let crc = 0xFFFFFFFF;
    for (let index = 0; index < buffer.length; index += 1) {
        crc = CRC_TABLE[(crc ^ buffer[index]) & 0xFF] ^ (crc >>> 8);
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
}

const crc32 = typeof zlib.crc32 === 'function' ? buffer => zlib.crc32(buffer) >>> 0 : crc32Fallback;

// entries: [[file name, string or Buffer], ...] -> the bytes of a zip archive.
function createZip(entries, modified = new Date()) {
    if (entries.length > 0xFFFF) {
        throw new Error(`Too many files for one archive: ${entries.length}.`);
    }
    const dosTime = (modified.getHours() << 11) | (modified.getMinutes() << 5) | (modified.getSeconds() >> 1);
    const dosDate = ((Math.max(modified.getFullYear(), 1980) - 1980) << 9) | ((modified.getMonth() + 1) << 5) | modified.getDate();

    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const [name, content] of entries) {
        const nameBytes = Buffer.from(name, 'ascii');
        const data = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
        const compressed = zlib.deflateRawSync(data);
        if (data.length > 0xFFFFFFFE || compressed.length > 0xFFFFFFFE || offset > 0xFFFFFFFE) {
            throw new Error(`${name} is too large for this archive format.`);
        }
        const checksum = crc32(data);

        const local = Buffer.alloc(30);
        local.writeUInt32LE(0x04034B50, 0);       // local file header
        local.writeUInt16LE(20, 4);               // version needed: 2.0
        local.writeUInt16LE(0, 6);                // flags
        local.writeUInt16LE(8, 8);                // method: deflate
        local.writeUInt16LE(dosTime, 10);
        local.writeUInt16LE(dosDate, 12);
        local.writeUInt32LE(checksum, 14);
        local.writeUInt32LE(compressed.length, 18);
        local.writeUInt32LE(data.length, 22);
        local.writeUInt16LE(nameBytes.length, 26);
        local.writeUInt16LE(0, 28);               // extra field length
        localParts.push(local, nameBytes, compressed);

        const central = Buffer.alloc(46);
        central.writeUInt32LE(0x02014B50, 0);     // central directory header
        central.writeUInt16LE(20, 4);             // version made by
        central.writeUInt16LE(20, 6);             // version needed
        central.writeUInt16LE(0, 8);              // flags
        central.writeUInt16LE(8, 10);             // method: deflate
        central.writeUInt16LE(dosTime, 12);
        central.writeUInt16LE(dosDate, 14);
        central.writeUInt32LE(checksum, 16);
        central.writeUInt32LE(compressed.length, 20);
        central.writeUInt32LE(data.length, 24);
        central.writeUInt16LE(nameBytes.length, 28);
        central.writeUInt16LE(0, 30);             // extra field length
        central.writeUInt16LE(0, 32);             // comment length
        central.writeUInt16LE(0, 34);             // disk number
        central.writeUInt16LE(0, 36);             // internal attributes
        central.writeUInt32LE(0, 38);             // external attributes
        central.writeUInt32LE(offset, 42);        // where the local header starts
        centralParts.push(central, nameBytes);

        offset += local.length + nameBytes.length + compressed.length;
    }

    const centralDirectory = Buffer.concat(centralParts);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054B50, 0);             // end of central directory
    end.writeUInt16LE(0, 4);
    end.writeUInt16LE(0, 6);
    end.writeUInt16LE(entries.length, 8);
    end.writeUInt16LE(entries.length, 10);
    end.writeUInt32LE(centralDirectory.length, 12);
    end.writeUInt32LE(offset, 16);
    end.writeUInt16LE(0, 20);

    return Buffer.concat([...localParts, centralDirectory, end]);
}

function escapeXml(text) {
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

// Text as a workbook stores it. XML cannot carry most control characters;
// Excel writes them as _xHHHH_, and a literal "_xHHHH_" as "_x005F_xHHHH_".
function toXlsxText(text) {
    return escapeXml(
        String(text)
            .replace(/\r\n?/g, '\n')
            .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '\uFFFD')
            .replace(/_x([0-9A-Fa-f]{4})_/g, '_x005F_x$1_')
            .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,
                character => `_x${character.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}_`)
    );
}

// Excel forbids \ / ? * [ ] : in a sheet name, an apostrophe at either end,
// more than 31 characters, an empty name and the name "History".
function sanitizeSheetName(name) {
    let cleaned = String(name)
        .replace(/[\\/?*[\]:\u0000-\u001F]/g, '')
        .trim()
        .replace(/^'+|'+$/g, '')
        .trim();
    let shortened = '';
    for (const character of cleaned) {
        if (shortened.length + character.length > EXCEL_MAX_SHEET_NAME) break;
        shortened += character;
    }
    cleaned = shortened.trim().replace(/'+$/g, '');
    if (cleaned === '' || lower(cleaned) === 'history') cleaned = cleaned === '' ? 'Sheet' : `${cleaned}_`;
    return cleaned;
}

// Sheet names must also differ from each other, whatever the case.
function uniqueSheetNames(names) {
    const taken = new Set();
    return names.map(name => {
        const base = sanitizeSheetName(name);
        let candidate = base;
        for (let count = 2; taken.has(lower(candidate)); count += 1) {
            const suffix = `_${count}`;
            candidate = `${base.slice(0, EXCEL_MAX_SHEET_NAME - suffix.length)}${suffix}`;
        }
        taken.add(lower(candidate));
        return candidate;
    });
}

function columnLetters(index) {
    let letters = '';
    for (let number = index + 1; number > 0; number = Math.floor((number - 1) / 26)) {
        letters = String.fromCharCode(65 + ((number - 1) % 26)) + letters;
    }
    return letters;
}

// Roughly how many characters wide a cell's text is (wide scripts count double).
function displayWidth(text) {
    let widest = 0;
    for (const line of String(text).split('\n')) {
        let width = 0;
        for (const character of line) {
            width += character.codePointAt(0) >= 0x2E80 ? 2 : 1;
        }
        if (width > widest) widest = width;
    }
    return widest;
}

const XML_DECLARATION = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const SPREADSHEET_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const RELATIONSHIP_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE_RELATIONSHIP_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const WIDTH_SAMPLE_ROWS = 500;
const MIN_COLUMN_WIDTH = 6;
const MAX_COLUMN_WIDTH = 60;

// Cell styles: 0 default, 1 bold (header rows), 2 wrapped text, 3 bold and
// wrapped. The wrapped ones are for the README, which is read, not filtered.
const STYLES_XML = `${XML_DECLARATION}<styleSheet xmlns="${SPREADSHEET_NS}">`
    + '<fonts count="2">'
    + '<font><sz val="11"/><name val="Calibri"/><family val="2"/></font>'
    + '<font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font>'
    + '</fonts>'
    + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
    + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
    + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    + '<cellXfs count="4">'
    + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
    + '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
    + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>'
    + '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>'
    + '</cellXfs>'
    + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
    + '</styleSheet>';

function renderWorksheet(sheet, state, isFirstSheet) {
    const header = sheet.columns ? sheet.columns.map(column => column.header) : null;
    const types = sheet.columns ? sheet.columns.map(column => column.type) : [];
    const rowCount = sheet.rows.length + (header ? 1 : 0);
    let columnCount = header ? header.length : 0;
    for (const row of sheet.rows) {
        if (row.length > columnCount) columnCount = row.length;
    }
    if (rowCount > EXCEL_MAX_ROWS) {
        throw new Error(`Sheet ${sheet.name} has ${rowCount} rows; an Excel sheet holds ${EXCEL_MAX_ROWS}. Use --format=csv for this database.`);
    }
    if (columnCount > EXCEL_MAX_COLUMNS) {
        throw new Error(`Sheet ${sheet.name} has ${columnCount} columns; an Excel sheet holds ${EXCEL_MAX_COLUMNS}.`);
    }

    const widths = new Array(columnCount).fill(0);
    const letters = Array.from({ length: columnCount }, (unused, index) => columnLetters(index));
    const rowsXml = [];

    const renderRow = (cells, bold, cellTypes, measure) => {
        const rowNumber = rowsXml.length + 1;
        let xml = `<row r="${rowNumber}">`;
        for (let index = 0; index < cells.length; index += 1) {
            const cell = toXlsxCell(cells[index], cellTypes[index]);
            if (cell === null) continue;
            const styleIndex = (bold ? 1 : 0) + (sheet.wrapText ? 2 : 0);
            const style = styleIndex > 0 ? ` s="${styleIndex}"` : '';
            if (typeof cell === 'number') {
                xml += `<c r="${letters[index]}${rowNumber}"${style}><v>${cell}</v></c>`;
                if (measure) widths[index] = Math.max(widths[index], String(cell).length);
            } else {
                let text = cell;
                if (text.length > EXCEL_MAX_CELL_CHARACTERS) {
                    text = text.slice(0, EXCEL_MAX_CELL_CHARACTERS).replace(/[\uD800-\uDBFF]$/, '');
                    state.truncatedCells += 1;
                }
                if (text === '') continue;
                xml += `<c r="${letters[index]}${rowNumber}" t="s"${style}><v>${state.stringIndex(text)}</v></c>`;
                if (measure) widths[index] = Math.max(widths[index], displayWidth(text) + (bold ? 1 : 0));
            }
        }
        rowsXml.push(`${xml}</row>`);
    };

    if (header) renderRow(header, true, header.map(() => 'text'), true);
    sheet.rows.forEach((row, index) => {
        renderRow(row, Boolean(sheet.boldRows && sheet.boldRows.has(index)), types, index < WIDTH_SAMPLE_ROWS);
    });

    const frozenRows = header ? 1 : 0;
    const frozenColumns = header ? Math.min(sheet.freezeColumns || 0, Math.max(columnCount - 1, 0)) : 0;
    let pane = '';
    if (frozenRows > 0 || frozenColumns > 0) {
        const activePane = frozenRows > 0 && frozenColumns > 0 ? 'bottomRight' : (frozenRows > 0 ? 'bottomLeft' : 'topRight');
        pane = '<pane'
            + (frozenColumns > 0 ? ` xSplit="${frozenColumns}"` : '')
            + (frozenRows > 0 ? ` ySplit="${frozenRows}"` : '')
            + ` topLeftCell="${columnLetters(frozenColumns)}${frozenRows + 1}" activePane="${activePane}" state="frozen"/>`;
    }

    const columnsXml = widths.map((measured, index) => {
        const preset = sheet.columnWidths && sheet.columnWidths[index];
        const width = preset || Math.min(Math.max(measured + 2, MIN_COLUMN_WIDTH), MAX_COLUMN_WIDTH);
        return `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`;
    }).join('');

    const lastCell = columnCount > 0 && rowCount > 0 ? `${columnLetters(columnCount - 1)}${rowCount}` : 'A1';
    return `${XML_DECLARATION}<worksheet xmlns="${SPREADSHEET_NS}">`
        + `<dimension ref="${lastCell === 'A1' ? 'A1' : `A1:${lastCell}`}"/>`
        + `<sheetViews><sheetView${isFirstSheet ? ' tabSelected="1"' : ''} workbookViewId="0">${pane}</sheetView></sheetViews>`
        + '<sheetFormatPr defaultRowHeight="15"/>'
        + (columnsXml ? `<cols>${columnsXml}</cols>` : '')
        + `<sheetData>${rowsXml.join('')}</sheetData>`
        + '</worksheet>';
}

// sheets: [{ name, columns: [{ header, type }] or null, rows: [[value, ...]],
//            boldRows?, wrapText?, freezeColumns?, columnWidths? }]
// Returns the bytes of an .xlsx file, the sheet names as written, and how many
// cells had to be cut to Excel's limit.
function buildXlsx(sheets, { modified = new Date() } = {}) {
    if (sheets.length === 0) {
        throw new Error('A workbook needs at least one sheet.');
    }
    const sheetNames = uniqueSheetNames(sheets.map(sheet => sheet.name));
    const strings = new Map();
    const state = {
        truncatedCells: 0,
        references: 0,
        stringIndex(text) {
            this.references += 1;
            if (!strings.has(text)) strings.set(text, strings.size);
            return strings.get(text);
        }
    };

    const worksheets = sheets.map((sheet, index) => renderWorksheet(sheet, state, index === 0));

    const sharedStrings = `${XML_DECLARATION}<sst xmlns="${SPREADSHEET_NS}" count="${state.references}" uniqueCount="${strings.size}">`
        + [...strings.keys()].map(text => `<si><t xml:space="preserve">${toXlsxText(text)}</t></si>`).join('')
        + '</sst>';

    const contentTypes = `${XML_DECLARATION}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
        + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        + '<Default Extension="xml" ContentType="application/xml"/>'
        + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
        + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
        + '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>'
        + sheets.map((sheet, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
        + '</Types>';

    const rootRelationships = `${XML_DECLARATION}<Relationships xmlns="${PACKAGE_RELATIONSHIP_NS}">`
        + `<Relationship Id="rId1" Type="${RELATIONSHIP_NS}/officeDocument" Target="xl/workbook.xml"/>`
        + '</Relationships>';

    const workbook = `${XML_DECLARATION}<workbook xmlns="${SPREADSHEET_NS}" xmlns:r="${RELATIONSHIP_NS}">`
        + '<bookViews><workbookView/></bookViews>'
        + `<sheets>${sheetNames.map((name, index) => `<sheet name="${escapeXml(name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join('')}</sheets>`
        + '</workbook>';

    const workbookRelationships = `${XML_DECLARATION}<Relationships xmlns="${PACKAGE_RELATIONSHIP_NS}">`
        + sheets.map((sheet, index) => `<Relationship Id="rId${index + 1}" Type="${RELATIONSHIP_NS}/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`).join('')
        + `<Relationship Id="rId${sheets.length + 1}" Type="${RELATIONSHIP_NS}/styles" Target="styles.xml"/>`
        + `<Relationship Id="rId${sheets.length + 2}" Type="${RELATIONSHIP_NS}/sharedStrings" Target="sharedStrings.xml"/>`
        + '</Relationships>';

    const buffer = createZip([
        ['[Content_Types].xml', contentTypes],
        ['_rels/.rels', rootRelationships],
        ['xl/workbook.xml', workbook],
        ['xl/_rels/workbook.xml.rels', workbookRelationships],
        ['xl/styles.xml', STYLES_XML],
        ['xl/sharedStrings.xml', sharedStrings],
        ...worksheets.map((xml, index) => [`xl/worksheets/sheet${index + 1}.xml`, xml])
    ], modified);

    return { buffer, sheetNames, truncatedCells: state.truncatedCells };
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

// One field, RFC 4180. Text that Excel would run as a formula (it starts with
// = + - @, a tab or a carriage return) gets an apostrophe in front; a plain
// number such as -83.05 is left alone.
function csvField(value) {
    if (value === null || value === undefined) return '';
    let text = valueToText(value);
    if (typeof value !== 'number' && typeof value !== 'bigint' && /^[=+\-@\t\r]/.test(text) && !PLAIN_NUMBER.test(text)) {
        text = `'${text}`;
    }
    if (/[",\r\n]/.test(text) || /^\s|\s$/.test(text)) {
        return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
}

// A whole file: UTF-8 with a byte-order mark (so Excel reads it as UTF-8),
// CRLF line ends.
function toCsv(headers, rows) {
    const lines = [headers, ...rows].map(row => row.map(csvField).join(','));
    return `\uFEFF${lines.join('\r\n')}\r\n`;
}

function readmeAsText(readme) {
    return `${readme.rows.map(row => row.filter(cell => !isBlank(cell)).join('\t')).join('\n')}\n`;
}

// ---------------------------------------------------------------------------
// SQL: INSERT statements only
// ---------------------------------------------------------------------------

// The driver's escape() writes a plain object as `key` = value pairs, which is
// right for UPDATE ... SET and wrong for a value. A JSON column goes in as text.
function toSqlValue(value) {
    if (value === undefined) return null;
    if (value !== null && typeof value === 'object' && !Buffer.isBuffer(value) && !(value instanceof Date)) {
        return JSON.stringify(value);
    }
    return value;
}

function buildSqlInserts({ tables, escape, databaseName, exportedAt, masking, includeNames, skippedNameColumns }) {
    const lines = [
        `-- Data of ${databaseName}: INSERT statements only (no DROP, no CREATE).`,
        `-- Written ${formatLocalTimestamp(exportedAt)} by scripts/export-database.js. Encoding: UTF-8 (utf8mb4).`,
        '--',
        '-- This is not a backup and cannot restore the database:',
        `--   never exported: ${NEVER_EXPORT_TABLES.join(', ')}`,
        masking.maskedColumns.length > 0
            ? `--   contributor codes (C01, C02 ...) in place of account IDs: ${masking.maskedColumns.join(', ')}`
                + '\n--   (text in columns that are INT in the application, so these rows cannot be loaded into its database by mistake)'
            : '--   no column with an account ID was found',
        includeNames || skippedNameColumns.length === 0
            ? '--   no name column was left out'
            : `--   left out: ${skippedNameColumns.join(', ')}`,
        '-- For a restorable dump use scripts/backup-database.js.',
        ''
    ];

    // Reference lists first: the sample tables point at them.
    const ordered = [...tables.filter(table => table.kind === 'reference'), ...tables.filter(table => table.kind !== 'reference')];
    for (const table of ordered) {
        lines.push(`-- ${table.name}: ${table.rows.length} row(s)`);
        const columnList = table.columns.map(column => quoteIdentifier(column.name)).join(', ');
        for (let start = 0; start < table.rows.length; start += SQL_INSERT_BATCH) {
            const values = table.rows
                .slice(start, start + SQL_INSERT_BATCH)
                .map(row => `(${table.columns.map(column => escape(toSqlValue(row[column.name]))).join(', ')})`);
            lines.push(`INSERT INTO ${quoteIdentifier(table.name)} (${columnList}) VALUES\n${values.join(',\n')};`);
        }
        lines.push('');
    }
    return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Reading everything (database only, no files)
// ---------------------------------------------------------------------------

async function collectExport({ connection, databaseName, includeNames = false, exportedAt = new Date() }) {
    if (!databaseName) {
        throw new Error('DB_NAME is required');
    }
    const query = createReadOnlyQuery(connection);
    const notes = [];
    let selection;
    let schema;
    const tables = [];
    const nameColumnsFound = [];

    await query(READ_ONLY_SETUP[0]);
    await query(READ_ONLY_SETUP[1]);
    try {
        schema = await readSchema(query, databaseName);
        selection = classifyTables(schema.tableRows);
        const nameColumns = columnSet(NAME_COLUMNS);

        for (const [kind, tableNames] of [['data', selection.data], ['reference', selection.reference]]) {
            for (const name of tableNames) {
                const columns = schema.columnsByTable.get(lower(name)) || [];
                const withNames = nameColumns.get(lower(name)) || new Set();
                for (const column of columns) {
                    if (withNames.has(lower(column.name))) nameColumnsFound.push(`${name}.${column.name}`);
                }
                tables.push(await readTable(query, name, kind, columns, includeNames ? new Set() : withNames));
            }
        }
        await query('COMMIT');
    } catch (error) {
        try {
            await query('ROLLBACK');
        } catch (rollbackError) {
            // The first error is the one worth reporting.
        }
        throw error;
    }

    // From here on only the masked copies exist.
    const masking = maskUserIds(tables, schema.foreignKeys);

    const sheets = [];
    const samples = buildSamplesSheet(tables, notes);
    if (samples) sheets.push(samples);
    for (const config of DETAIL_SHEETS) {
        const sheet = buildDetailSheet(config, tables);
        if (sheet) sheets.push(sheet);
    }
    for (const table of tables) sheets.push(buildTableSheet(table));

    const skippedNameColumns = includeNames ? [] : nameColumnsFound;
    return { databaseName, exportedAt, includeNames, selection, tables, sheets, masking, nameColumnsFound, skippedNameColumns, notes };
}

// ---------------------------------------------------------------------------
// Writing the files
// ---------------------------------------------------------------------------

// True for a folder inside the project that is not exports/: git would see
// the files written there.
function isOutsideIgnoredFolder(directory) {
    const relative = path.relative(PROJECT_ROOT, directory);
    if (relative.startsWith('..') || path.isAbsolute(relative)) return false;
    return relative.split(path.sep)[0] !== 'exports';
}

function safeFileName(name) {
    return String(name).replace(/[^A-Za-z0-9._-]/g, '_') || '_';
}

// Mode 0600, never over an existing file, and never a half-written file under
// the final name.
function writePrivateFile(filePath, content) {
    if (fs.existsSync(filePath)) {
        throw new Error(`${filePath} already exists; nothing was overwritten.`);
    }
    const temporary = `${filePath}.part`;
    fs.writeFileSync(temporary, content, { mode: 0o600 });
    fs.chmodSync(temporary, 0o600);
    fs.renameSync(temporary, filePath);
}

function writeExportFiles(collected, { formats, outDir, escape }) {
    const { databaseName, exportedAt, includeNames, selection, tables, sheets, masking, nameColumnsFound, skippedNameColumns, notes } = collected;
    fs.mkdirSync(outDir, { recursive: true, mode: 0o700 });
    const base = path.join(outDir, `${safeFileName(databaseName)}_export_${timestampForFilename(exportedAt)}`);
    const sheetNames = uniqueSheetNames(['README', ...sheets.map(sheet => sheet.name)]).slice(1);
    const readme = (extraNotes, names = sheetNames) => buildReadmeSheet({
        databaseName, exportedAt, includeNames, sheets, sheetNames: names, selection, masking, nameColumnsFound,
        notes: [...notes, ...extraNotes]
    });
    const files = [];

    if (formats.includes('xlsx')) {
        // Built twice when a cell had to be cut, so that the README says so.
        let workbook = buildXlsx([readme([]), ...sheets], { modified: exportedAt });
        if (workbook.truncatedCells > 0) {
            const note = `${workbook.truncatedCells} cell(s) hold more than ${EXCEL_MAX_CELL_CHARACTERS} characters, the most an Excel cell can take, and were cut in this workbook. The csv and sql formats keep the whole text.`;
            notes.push(note);
            workbook = buildXlsx([readme([]), ...sheets], { modified: exportedAt });
        }
        const filePath = `${base}.xlsx`;
        writePrivateFile(filePath, workbook.buffer);
        files.push({ format: 'xlsx', path: filePath, bytes: workbook.buffer.length, sheets: workbook.sheetNames.length });
    }

    if (formats.includes('csv')) {
        const directory = `${base}_csv`;
        if (fs.existsSync(directory)) {
            throw new Error(`${directory} already exists; nothing was overwritten.`);
        }
        // Filled under a temporary name, so the folder is complete or absent.
        const temporary = `${directory}.part`;
        fs.rmSync(temporary, { recursive: true, force: true });
        fs.mkdirSync(temporary, { mode: 0o700 });
        let bytes = 0;
        const fileNames = [];
        for (const sheet of sheets) {
            let fileName = safeFileName(sheet.name);
            for (let count = 2; fileNames.some(taken => lower(taken) === lower(`${fileName}.csv`)); count += 1) {
                fileName = `${safeFileName(sheet.name)}_${count}`;
            }
            fileNames.push(`${fileName}.csv`);
            const content = toCsv(sheet.columns.map(column => column.header), sheet.rows);
            writePrivateFile(path.join(temporary, `${fileName}.csv`), content);
            bytes += Buffer.byteLength(content);
        }
        const readmeText = readmeAsText(readme(
            ['In the csv files, text that starts with = + - or @ has an apostrophe in front, so that Excel does not run it as a formula.'],
            fileNames
        ));
        writePrivateFile(path.join(temporary, 'README.txt'), readmeText);
        fs.renameSync(temporary, directory);
        files.push({ format: 'csv', path: directory, bytes: bytes + Buffer.byteLength(readmeText), sheets: sheets.length });
    }

    if (formats.includes('sql')) {
        const content = buildSqlInserts({ tables, escape, databaseName, exportedAt, masking, includeNames, skippedNameColumns });
        const filePath = `${base}.sql`;
        writePrivateFile(filePath, content);
        files.push({ format: 'sql', path: filePath, bytes: Buffer.byteLength(content), sheets: tables.length });
    }

    return files;
}

// connection: a mysql2 promise connection (or anything with query() and
// escape()). The caller opens and closes it.
async function exportDatabase({
    connection,
    databaseName,
    formats = ['xlsx'],
    outDir = DEFAULT_OUTPUT_DIRECTORY,
    includeNames = false,
    now = new Date(),
    log = console
}) {
    const collected = await collectExport({ connection, databaseName, includeNames, exportedAt: now });
    const { selection, tables, masking, nameColumnsFound, skippedNameColumns, notes } = collected;

    const rowTotal = tables.reduce((sum, table) => sum + table.rows.length, 0);
    log.log(`Read ${tables.length} tables (${selection.data.length} with sample data, ${selection.reference.length} reference lists), ${rowTotal} rows.`);
    if (selection.neverExported.length > 0) {
        log.log(`Never exported (account data): ${selection.neverExported.join(', ')}.`);
    }
    for (const entry of selection.notExported) {
        log.warn(`WARNING: ${entry.name} was NOT exported: ${entry.reason}. `
            + 'If it should be exported, add it to the lists at the top of scripts/export-database.js; '
            + 'if it holds account data, add it to NEVER_EXPORT_TABLES.');
    }
    log.log(masking.maskedColumns.length > 0
        ? `Contributor codes (${masking.contributorCount}) in place of account IDs: ${masking.maskedColumns.join(', ')}.`
        : 'No column with an account ID was found.');
    if (includeNames && nameColumnsFound.length > 0) {
        log.log(`Names are included (--include-names): ${nameColumnsFound.join(', ')}.`);
    } else if (skippedNameColumns.length > 0) {
        log.log(`Left out: ${skippedNameColumns.join(', ')} (use --include-names to export it).`);
    }

    const files = writeExportFiles(collected, { formats, outDir, escape: value => connection.escape(value) });
    for (const note of notes) log.warn(`Note: ${note}`);
    for (const file of files) {
        log.log(`Wrote ${file.path} (${file.bytes} bytes).`);
    }

    if (isOutsideIgnoredFolder(outDir)) {
        log.warn(`WARNING: ${outDir} is inside the project and may not be git-ignored. Never commit export files.`);
    }

    return {
        files,
        tables: tables.map(table => ({ name: table.name, kind: table.kind, rows: table.rows.length })),
        neverExported: selection.neverExported,
        notExported: selection.notExported,
        maskedColumns: masking.maskedColumns,
        contributorCount: masking.contributorCount,
        skippedNameColumns,
        notes
    };
}

// ---------------------------------------------------------------------------
// Command line entry
// ---------------------------------------------------------------------------

async function main(argv = process.argv.slice(2), env = process.env, { log = console, createConnection } = {}) {
    let options;
    try {
        options = parseArgs(argv);
    } catch (error) {
        if (!(error instanceof UsageError)) throw error;
        log.error(error.message);
        log.error('Run with --help to see the options.');
        return 2;
    }
    if (options.help) {
        log.log(USAGE);
        return 0;
    }

    const databaseName = env.DB_NAME;
    if (!databaseName) {
        log.error('DB_NAME is required. Set it in .env, or name the file: node --env-file=.env.production scripts/export-database.js');
        return 2;
    }
    const port = Number.parseInt(env.DB_PORT, 10) || 3306;
    log.log(`Database: ${databaseName} @ ${env.DB_HOST || 'localhost (default)'}:${port}`);
    log.log('Read-only export: nothing in the database is changed.');

    let connection;
    try {
        const connect = createConnection || require('mysql2/promise').createConnection;
        connection = await connect({
            host: env.DB_HOST,
            port,
            user: env.DB_USER,
            password: env.DB_PASS,
            database: databaseName,
            charset: 'utf8mb4',
            dateStrings: true,
            supportBigNumbers: true
        });
        await exportDatabase({
            connection,
            databaseName,
            formats: options.formats,
            outDir: options.outDir || DEFAULT_OUTPUT_DIRECTORY,
            includeNames: options.includeNames,
            log
        });
        return 0;
    } catch (error) {
        log.error(`Export failed: ${error.message}`);
        return 1;
    } finally {
        if (connection) {
            try {
                await connection.end();
            } catch (error) {
                // Nothing to do: the export itself has already succeeded or failed.
            }
        }
    }
}

if (require.main === module) {
    require('dotenv').config();
    main().then(code => {
        process.exitCode = code;
    });
}

module.exports = {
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
};
