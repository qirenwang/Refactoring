'use strict';

// db/20261117_relax_date_accessed_for_unpublished.sql: the access date becomes
// optional for the Unpublished source types (5-8). The migration replaces the
// chk_date_accessed CHECK under the same name. These tests pin its shape (it
// needs no database) and check that the SQL rule and the application rule in
// public/js/publication-form-utils.js accept exactly the same rows.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    DATA_SOURCE_MESSAGES,
    getSourceTypeRules,
    validateDataSourceDetails
} = require('../public/js/publication-form-utils');

const migration = fs.readFileSync(
    path.join(__dirname, '..', 'db', '20261117_relax_date_accessed_for_unpublished.sql'),
    'utf8'
);
// What actually runs: comment lines removed (the header quotes the SQL for
// going back to the strict rule, which must not count as part of the script).
const executable = migration.replace(/^\s*--.*$/gm, '');
const statements = executable.split(';').map(statement => statement.trim()).filter(Boolean);

// The new rule, with the three type lists captured.
const NEW_RULE = new RegExp([
    'CHECK \\(\\(`source_type_id` = (\\d) AND `date_accessed` IS NOT NULL\\)',
    'OR \\(`source_type_id` IN \\(([\\d, ]+)\\)\\)',
    'OR \\(`source_type_id` IN \\(([\\d, ]+)\\) AND `date_accessed` IS NULL\\)\\)'
].join('\\s+'));
const ABORT_TABLE = 'ABORTED - date_accessed breaks the new rule - fix rows first';

const addConstraint = statements.filter(statement => /ADD CONSTRAINT/i.test(statement));

test('chk_date_accessed is re-created under the same name with the relaxed rule', () => {
    assert.equal(addConstraint.length, 1);
    assert.match(addConstraint[0], /^ALTER TABLE `DataSourceReference` ADD CONSTRAINT `chk_date_accessed`\s+CHECK /);

    const [, requiredType, optionalTypes, blankTypes] = addConstraint[0].match(NEW_RULE);
    assert.equal(requiredType, '4');
    assert.deepEqual(optionalTypes.split(', ').map(Number), [5, 6, 7, 8]);
    assert.deepEqual(blankTypes.split(', ').map(Number), [1, 2, 3]);

    // The strict rule (a date for type 4 only) is left only in the comments.
    assert.doesNotMatch(executable, /<> 4/);
    assert.match(migration, /--\s+OR \(`source_type_id` <> 4 AND `date_accessed` IS NULL\)\);/);
});

test('the old constraint is dropped portably, guarded, and only after the self-check', () => {
    // One DROP, in a prepared statement that runs only if the constraint exists.
    assert.match(
        executable,
        /SET @sql = IF\(@has_chk > 0,\s+'ALTER TABLE `DataSourceReference` DROP CONSTRAINT `chk_date_accessed`',\s+'SELECT /
    );
    assert.equal((executable.match(/DROP CONSTRAINT/g) || []).length, 1);
    assert.match(
        executable,
        /SET @has_chk = \(SELECT COUNT\(\*\) FROM INFORMATION_SCHEMA\.CHECK_CONSTRAINTS\s+WHERE CONSTRAINT_SCHEMA = DATABASE\(\) AND CONSTRAINT_NAME = 'chk_date_accessed'\)/
    );
    // MariaDB-only / MySQL-only spellings would break the other engine; and
    // MySQL's INFORMATION_SCHEMA.CHECK_CONSTRAINTS has no TABLE_NAME column.
    assert.doesNotMatch(executable, /DROP CONSTRAINT IF EXISTS/i);
    assert.doesNotMatch(executable, /DROP CHECK/i);
    assert.doesNotMatch(executable, /CHECK_CONSTRAINTS[^;]*TABLE_NAME/);

    // The self-check uses the new rule and aborts before the first change.
    const selfCheck = statements.find(statement => /^SET @bad_date_rows/.test(statement));
    assert.match(selfCheck, /SELECT COUNT\(\*\) FROM `DataSourceReference`\s+WHERE NOT \(/);
    const [, requiredType, optionalTypes, blankTypes] = selfCheck.replace('WHERE NOT (', 'CHECK (').match(NEW_RULE);
    assert.deepEqual([requiredType, optionalTypes, blankTypes], ['4', '5, 6, 7, 8', '1, 2, 3']);
    assert.match(executable, new RegExp(`IF\\(@bad_date_rows > 0,\\s+'SELECT \\* FROM \`${ABORT_TABLE}\`',`));
    // A table name over 64 characters would fail with "identifier too long"
    // instead of naming the problem.
    assert.ok(ABORT_TABLE.length <= 64);

    const abortAt = executable.indexOf(ABORT_TABLE);
    const firstDrop = executable.indexOf('DROP CONSTRAINT');
    const firstAlterStatement = executable.indexOf('\nALTER TABLE');
    assert.ok(abortAt > 0 && abortAt < firstDrop && firstDrop < firstAlterStatement);
});

test('the migration changes only that constraint and the column comment', () => {
    const verbs = [...new Set(statements.map(statement => statement.split(/\s+/)[0].toUpperCase()))].sort();
    assert.deepEqual(verbs, ['ALTER', 'DEALLOCATE', 'EXECUTE', 'PREPARE', 'SELECT', 'SET']);
    assert.doesNotMatch(executable, /\b(RENAME|TRUNCATE|DELETE|INSERT|UPDATE|CREATE|DROP TABLE|DROP COLUMN)\b/i);

    // Two plain ALTERs (the DROP lives inside the guarded string), both on DataSourceReference.
    const alters = statements.filter(statement => /^ALTER TABLE/i.test(statement));
    assert.equal(alters.length, 2);
    alters.forEach(statement => assert.match(statement, /^ALTER TABLE `DataSourceReference` /));
    assert.equal(alters[0], addConstraint[0]);

    // The column keeps its definition and position; only the comment changes.
    assert.match(
        alters[1],
        /^ALTER TABLE `DataSourceReference` MODIFY COLUMN `date_accessed` DATE NULL\s+COMMENT '[^']*required for type 4[^']*optional for types 5-8[^']*NULL for types 1-3'$/
    );
    assert.doesNotMatch(alters[1], /\b(FIRST|AFTER|NOT NULL|DEFAULT)\b/);
});

test('the CHECK and the application rule accept the same rows', () => {
    const [, requiredType, optionalTypes, blankTypes] = addConstraint[0].match(NEW_RULE);
    const optional = optionalTypes.split(', ').map(Number);
    const blank = blankTypes.split(', ').map(Number);
    // The CHECK, as a predicate over (source_type_id, date_accessed).
    const checkAccepts = (typeId, date) =>
        (typeId === Number(requiredType) && date !== null) ||
        optional.includes(typeId) ||
        (blank.includes(typeId) && date === null);

    const dateMessages = [
        DATA_SOURCE_MESSAGES.dateAccessedRequired,
        DATA_SOURCE_MESSAGES.dateAccessedFormat,
        DATA_SOURCE_MESSAGES.dateAccessedNotAllowed
    ];
    for (let typeId = 1; typeId <= 8; typeId += 1) {
        [null, '2026-10-15'].forEach(date => {
            const errors = validateDataSourceDetails({
                sourceTypeId: String(typeId),
                sourceTitle: 'Title',
                authorsOrOrganization: 'Authors or organization',
                journalPublisherOrRepository: 'Journal',
                citationText: 'Citation',
                publicationYear: typeId <= 4 ? '2025' : null,
                dateAccessed: date
            });
            assert.deepEqual(
                errors.filter(message => !dateMessages.includes(message)), [],
                `type ${typeId}: only access-date messages are expected`
            );
            assert.equal(errors.length === 0, checkAccepts(typeId, date), `type ${typeId}, date ${date}`);
        });

        // What the API writes (createPublication keeps the date only for a
        // type that allows one) always passes the CHECK once validation passed.
        const rules = getSourceTypeRules(typeId);
        assert.equal(rules.allowsDateAccessed, typeId === Number(requiredType) || optional.includes(typeId));
        assert.equal(rules.requiresDateAccessed, typeId === Number(requiredType));
        assert.equal(checkAccepts(typeId, rules.allowsDateAccessed ? '2026-10-15' : null), true);
    }
});
