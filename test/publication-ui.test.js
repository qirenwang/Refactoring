'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const test = require('node:test');

const ejs = require('ejs');
const {
    DATA_SOURCE_FORM_FIELDS,
    DATA_SOURCE_MESSAGES,
    getPublicationOptionLabel,
    getPublicationSelectionState,
    getSourceTypeRules,
    migrateLegacyDataSourceFields,
    normalizeDataSourcePayload,
    setPublicationFieldsLocked,
    validateDataSourceSelection
} = require('../public/js/publication-form-utils');
const { getPublicationInputState, validateDataSourceRules } = require('../routes/api')._internals;

const projectRoot = path.join(__dirname, '..');

// Rows as GET /api/data-sources returns them (DataSourceReference columns).
const publications = [
    {
        data_source_id: 101,
        source_type_id: 1,
        publication_year: 2024,
        authors_or_organization: 'Allen Smith; Maria Chen',
        source_title: 'Microplastics in lakes',
        journal_publisher_or_repository: 'Water Research',
        citation_text: 'Smith, A., & Chen, M. (2024). Microplastics in lakes. Water Research, 10(2), 1–10.'
    },
    {
        data_source_id: 102,
        source_type_id: 1,
        publication_year: 2024,
        authors_or_organization: 'Allen Smith; Maria Chen',
        source_title: 'Microplastics in rivers',
        journal_publisher_or_repository: 'Water Research',
        citation_text: 'Smith, A., & Chen, M. (2024). Microplastics in rivers. Water Research, 11(1), 20–30.'
    }
];

test('same-author same-year publications are distinguished by full citation and ID', () => {
    assert.equal(
        getPublicationOptionLabel(publications[0]),
        publications[0].citation_text
    );
    assert.equal(
        getPublicationOptionLabel(publications[1]),
        publications[1].citation_text
    );
    assert.notEqual(
        getPublicationOptionLabel(publications[0]),
        getPublicationOptionLabel(publications[1])
    );

    const selection = getPublicationSelectionState('102', publications);
    assert.equal(selection.publicationId, '102');
    assert.equal(selection.locked, true);
    assert.equal(selection.fields.citation_text, publications[1].citation_text);
    assert.equal(selection.fields.authors_or_organization, 'Allen Smith; Maria Chen');
    assert.equal(selection.fields.source_title, 'Microplastics in rivers');
    assert.equal(selection.fields.data_source_type_id, '1');
    assert.equal(selection.fields.publication_year, '2024');
    // Fields the row does not carry are filled with '' so stale values clear.
    assert.equal(selection.fields.date_accessed, '');
});

test('a data source without a citation is labelled by title, authors, and year', () => {
    assert.equal(
        getPublicationOptionLabel({
            data_source_id: 7,
            source_title: 'Beach Microplastics Observations',
            authors_or_organization: 'Individual Volunteers',
            publication_year: null
        }),
        'Beach Microplastics Observations - Individual Volunteers'
    );
});

test('blank publication selection leaves details editable and empty', () => {
    assert.deepEqual(getPublicationSelectionState('', publications), {
        publicationId: '',
        publication: null,
        locked: false,
        fields: {}
    });
});

test('publication detail fields lock for an existing selection and unlock when cleared', () => {
    const classNames = new Set();
    const attributes = new Map();
    const input = {
        tagName: 'INPUT',
        readOnly: false,
        classList: {
            toggle(name, enabled) {
                if (enabled) classNames.add(name);
                else classNames.delete(name);
            }
        },
        setAttribute(name, value) {
            attributes.set(name, value);
        },
        removeAttribute(name) {
            attributes.delete(name);
        }
    };
    const select = {
        tagName: 'SELECT',
        disabled: false,
        classList: input.classList,
        setAttribute: input.setAttribute,
        removeAttribute: input.removeAttribute
    };

    setPublicationFieldsLocked([input, select], true);
    assert.equal(input.readOnly, true);
    assert.equal(select.disabled, true);
    assert.equal(classNames.has('is-autofilled'), true);
    assert.equal(attributes.get('aria-readonly'), 'true');

    setPublicationFieldsLocked([input, select], false);
    assert.equal(input.readOnly, false);
    assert.equal(select.disabled, false);
    assert.equal(classNames.has('is-autofilled'), false);
    assert.equal(attributes.has('aria-readonly'), false);
});

test('data source form: mandatory type select plus the ten-field detail block', async () => {
    const html = await ejs.renderFile(
        path.join(projectRoot, 'views', 'data_forms', 'formpage2.ejs')
    );
    const normalizedHtml = html.replace(/\s+/g, ' ');

    assert.doesNotMatch(normalizedHtml, /name="publication_present"/, 'yes/no toggle is gone');
    assert.doesNotMatch(normalizedHtml, /name="publication_(?:id_num|authors|journal|full_citation_apa|pub_source_code)"/);
    DATA_SOURCE_FORM_FIELDS.forEach(field => {
        assert.match(normalizedHtml, new RegExp(`name="${field}"`), field);
    });
    assert.match(normalizedHtml, /Data Source \(<span class="required-marker">\*<\/span>\)/);
    assert.match(normalizedHtml, /Select Existing Data Source/);
    assert.match(normalizedHtml, /id="data-source-type-id"[^>]*class="[^"]*publication-source-select/);
    // Year and access date start hidden; the chosen type decides.
    assert.match(normalizedHtml, /id="publication-year-row" hidden/);
    assert.match(normalizedHtml, /id="date-accessed-row" hidden/);
    // The access date's (*) sits in its own wrapper so the form can hide it
    // for the types where the date is optional (5-8).
    assert.match(
        normalizedHtml,
        /Date Accessed<span id="date-accessed-required-marker"> \(<span class="required-marker">\*<\/span>\)<\/span>:<\/label>/
    );
    assert.match(
        normalizedHtml,
        /id="date-accessed-help"[^>]*data-required-text="[^"]+"[^>]*data-optional-text="Optional\. [^"]+"/
    );
    assert.match(normalizedHtml, /id="data-source-legacy-notice" role="status" hidden/);
    assert.match(
        normalizedHtml,
        /id="authors-or-organization"[^>]*aria-describedby="authors-or-organization-help"/
    );
    assert.match(normalizedHtml, /using the format First Last \(e\.g\., Allen Smith\)/);
    // Journal and full citation are required (validator enforces it); the
    // identifier/URL and project/collection stay optional.
    assert.match(normalizedHtml, /Journal, Publisher, or Repository \(<span class="required-marker">\*<\/span>\):/);
    assert.match(normalizedHtml, /Full Citation \(APA\) \(<span class="required-marker">\*<\/span>\):/);
    assert.match(normalizedHtml, /Identifier or URL:<\/label>/);
    assert.match(normalizedHtml, /Project or Collection Name:<\/label>/);
    // Publication year: lower bound in the input, upper bound (next year) in the validator.
    const yearInput = normalizedHtml.match(/<input type="number" id="publication-year"[^>]*>/)[0];
    assert.match(yearInput, /min="1900"/);
    assert.doesNotMatch(yearInput, /max=/);
});

test('source-type rules: year for types 1-4; access date required for type 4, allowed for types 4-8', () => {
    assert.deepEqual(
        [1, 2, 3, 4, 5, 6, 7, 8].map(id => getSourceTypeRules(String(id)).requiresYear),
        [true, true, true, true, false, false, false, false]
    );
    assert.deepEqual(
        [1, 2, 3, 4, 5, 6, 7, 8].map(id => getSourceTypeRules(id).requiresDateAccessed),
        [false, false, false, true, false, false, false, false]
    );
    assert.deepEqual(
        [1, 2, 3, 4, 5, 6, 7, 8].map(id => getSourceTypeRules(id).allowsDateAccessed),
        [false, false, false, true, true, true, true, true]
    );
    assert.equal(getSourceTypeRules('9').typeId, null);
    assert.equal(getSourceTypeRules('').typeId, null);
    assert.equal(getSourceTypeRules('').allowsDateAccessed, false);
});

// Runs the real updateDataSourceTypeUi() from form-handler.js against stand-ins
// for the page-2 elements it touches, and returns what it did to them.
async function runDataSourceTypeUi({ typeId = '', dataSourceId = '', year = '', dateAccessed = '' } = {}) {
    const handler = await fs.readFile(path.join(projectRoot, 'public', 'js', 'form-handler.js'), 'utf8');
    const source = handler.match(/\nfunction updateDataSourceTypeUi\(\) \{[\s\S]*?\n\}\n/);
    assert.ok(source, 'updateDataSourceTypeUi() not found in form-handler.js');

    const inputs = {
        publication_year: { value: year, required: false },
        date_accessed: { value: dateAccessed, required: false }
    };
    const row = fieldName => ({ hidden: true, querySelector: () => inputs[fieldName] });
    const elements = {
        'data-source-type-id': {
            value: typeId,
            selectedOptions: [{ dataset: { status: 'Status', description: 'Description' } }]
        },
        'data-source-detail-fields': { hidden: true },
        'publication-year-row': row('publication_year'),
        'date-accessed-row': row('date_accessed'),
        'date-accessed-required-marker': { hidden: false },
        'date-accessed-help': {
            textContent: 'required help',
            dataset: { requiredText: 'required help', optionalText: 'optional help' }
        },
        'data-source-type-help': { textContent: 'default help', dataset: {} }
    };
    const formData = { data_source_id: dataSourceId };
    if (year) formData.publication_year = year;
    if (dateAccessed) formData.date_accessed = dateAccessed;

    new Function('document', 'formData', 'publicationFormUtils', `${source[0]}\nupdateDataSourceTypeUi();`)(
        { getElementById: id => elements[id] || null },
        formData,
        require('../public/js/publication-form-utils')
    );

    return {
        formData,
        detailsHidden: elements['data-source-detail-fields'].hidden,
        yearRowHidden: elements['publication-year-row'].hidden,
        yearRequired: inputs.publication_year.required,
        yearValue: inputs.publication_year.value,
        dateRowHidden: elements['date-accessed-row'].hidden,
        dateRequired: inputs.date_accessed.required,
        dateValue: inputs.date_accessed.value,
        markerHidden: elements['date-accessed-required-marker'].hidden,
        dateHelp: elements['date-accessed-help'].textContent,
        typeHelp: elements['data-source-type-help'].textContent
    };
}

test('form: access-date row is required for type 4, optional for types 5-8, hidden for types 1-3', async () => {
    const repository = await runDataSourceTypeUi({ typeId: '4', year: '2025' });
    assert.equal(repository.dateRowHidden, false);
    assert.equal(repository.dateRequired, true);
    assert.equal(repository.markerHidden, false);
    assert.equal(repository.dateHelp, 'required help');
    assert.match(repository.typeHelp, /A publication year is required\. The date you accessed it is required\.$/);

    for (const typeId of ['5', '6', '7', '8']) {
        const unpublished = await runDataSourceTypeUi({ typeId, year: '2025', dateAccessed: '2026-10-15' });
        assert.equal(unpublished.dateRowHidden, false, typeId);
        assert.equal(unpublished.dateRequired, false, typeId);
        assert.equal(unpublished.markerHidden, true, typeId);
        assert.equal(unpublished.dateHelp, 'optional help', typeId);
        // The date typed stays; the year these types must not have is cleared.
        assert.equal(unpublished.dateValue, '2026-10-15', typeId);
        assert.equal(unpublished.formData.date_accessed, '2026-10-15', typeId);
        assert.equal(unpublished.yearRowHidden, true, typeId);
        assert.equal(unpublished.yearValue, '', typeId);
        assert.equal('publication_year' in unpublished.formData, false, typeId);
        assert.match(
            unpublished.typeHelp,
            /Unpublished data has no publication year\. The date you accessed it is optional\.$/,
            typeId
        );
    }

    for (const typeId of ['1', '2', '3']) {
        const published = await runDataSourceTypeUi({ typeId, year: '2025', dateAccessed: '2026-10-15' });
        assert.equal(published.dateRowHidden, true, typeId);
        assert.equal(published.dateRequired, false, typeId);
        // A date typed under another type is dropped, not sent.
        assert.equal(published.dateValue, '', typeId);
        assert.equal('date_accessed' in published.formData, false, typeId);
        assert.equal(published.yearRowHidden, false, typeId);
        assert.equal(published.yearRequired, true, typeId);
        assert.equal(published.yearValue, '2025', typeId);
        assert.match(published.typeHelp, /A publication year is required\.$/, typeId);
    }

    // No type chosen yet: the detail block stays hidden and nothing typed is lost.
    const noType = await runDataSourceTypeUi({ year: '2025', dateAccessed: '2026-10-15' });
    assert.equal(noType.detailsHidden, true);
    assert.equal(noType.dateRowHidden, true);
    assert.equal(noType.dateValue, '2026-10-15');
    assert.equal(noType.yearValue, '2025');
    assert.equal(noType.typeHelp, 'default help');
});

test('form: a reused (locked) source shows its access date only when it has one', async () => {
    const dated = await runDataSourceTypeUi({ typeId: '6', dataSourceId: '12', dateAccessed: '2026-10-15' });
    assert.equal(dated.detailsHidden, false);
    assert.equal(dated.dateRowHidden, false);
    assert.equal(dated.dateRequired, false);
    assert.equal(dated.markerHidden, true);
    assert.equal(dated.dateValue, '2026-10-15');

    const undated = await runDataSourceTypeUi({ typeId: '6', dataSourceId: '12' });
    assert.equal(undated.detailsHidden, false);
    assert.equal(undated.dateRowHidden, true);

    // Locked fields are never "required" (they are read-only), but a type-4
    // source keeps its (*) so the label matches what the type demands.
    const repository = await runDataSourceTypeUi({
        typeId: '4', dataSourceId: '12', year: '2025', dateAccessed: '2026-10-15'
    });
    assert.equal(repository.dateRowHidden, false);
    assert.equal(repository.dateRequired, false);
    assert.equal(repository.markerHidden, false);
    assert.equal(repository.yearRowHidden, false);
    assert.equal(repository.yearValue, '2025');
});

const journalArticle = {
    data_source_type_id: '1',
    source_title: 'Microplastics in Great Lakes Tributaries',
    authors_or_organization: 'Smith, J. A., & Lee, B.',
    publication_year: '2025',
    journal_publisher_or_repository: 'Journal of Great Lakes Research',
    citation_text: 'Smith, J. A., & Lee, B. (2025). Microplastics in Great Lakes Tributaries. Journal of Great Lakes Research.'
};
const currentYear = new Date().getUTCFullYear();

// Every case is checked by the form (validateDataSourceSelection) and by the
// API (validateDataSourceRules); both must give the same messages.
const parityCases = [
    ['nothing entered', {}],
    ['existing source', { data_source_id: '12' }],
    ['type 1 complete', journalArticle],
    ['type 1 without year', { ...journalArticle, publication_year: '' }],
    ['type 1 two-digit year', { ...journalArticle, publication_year: '25' }],
    ['type 1 year 1899', { ...journalArticle, publication_year: '1899' }],
    ['type 1 year two years ahead', { ...journalArticle, publication_year: String(currentYear + 2) }],
    ['type 1 current year', { ...journalArticle, publication_year: String(currentYear) }],
    ['type 1 next year (in press)', { ...journalArticle, publication_year: String(currentYear + 1) }],
    ['type 1 without journal', { ...journalArticle, journal_publisher_or_repository: '' }],
    ['type 1 without citation', { ...journalArticle, citation_text: '' }],
    ['type 7 without journal or citation', {
        ...journalArticle, data_source_type_id: '7', publication_year: '',
        journal_publisher_or_repository: '', citation_text: ''
    }],
    ['type 4 without access date', { ...journalArticle, data_source_type_id: '4' }],
    ['type 4 bad access date', { ...journalArticle, data_source_type_id: '4', date_accessed: '2026-02-30' }],
    ['type 4 complete', { ...journalArticle, data_source_type_id: '4', date_accessed: '2026-10-15' }],
    ['type 3 with access date', { ...journalArticle, data_source_type_id: '3', date_accessed: '2026-10-15' }],
    ['type 5 with access date', {
        ...journalArticle, data_source_type_id: '5', publication_year: '', date_accessed: '2026-10-15'
    }],
    ['type 6 bad access date', {
        ...journalArticle, data_source_type_id: '6', publication_year: '', date_accessed: '2026-02-30'
    }],
    ['type 8 with a year', { ...journalArticle, data_source_type_id: '8' }],
    ['type 8 complete', { ...journalArticle, data_source_type_id: '8', publication_year: '' }],
    ['type 8 complete with access date', {
        ...journalArticle, data_source_type_id: '8', publication_year: '', date_accessed: '2026-10-15'
    }],
    ['only a title', { source_title: 'Something' }],
    ['title too long', { ...journalArticle, source_title: 'x'.repeat(501) }]
];

test('form and API give identical data-source messages (new sample)', () => {
    parityCases.forEach(([name, state]) => {
        assert.deepEqual(
            validateDataSourceSelection(state, { required: true }),
            validateDataSourceRules(state, { required: true }),
            name
        );
    });
    assert.deepEqual(validateDataSourceSelection({}, { required: true }), [DATA_SOURCE_MESSAGES.required]);
    assert.deepEqual(validateDataSourceSelection(journalArticle), []);
    assert.ok(validateDataSourceSelection({ ...journalArticle, data_source_type_id: '8' })
        .includes(DATA_SOURCE_MESSAGES.yearNotAllowed));

    // Access date: optional for the Unpublished types, still refused for types 1-3.
    const unpublished = { ...journalArticle, data_source_type_id: '5', publication_year: '' };
    assert.deepEqual(validateDataSourceSelection(unpublished), []);
    assert.deepEqual(validateDataSourceSelection({ ...unpublished, date_accessed: '2026-10-15' }), []);
    assert.deepEqual(
        validateDataSourceSelection({ ...unpublished, date_accessed: '2026-02-30' }),
        [DATA_SOURCE_MESSAGES.dateAccessedFormat]
    );
    assert.deepEqual(
        validateDataSourceSelection({ ...journalArticle, data_source_type_id: '3', date_accessed: '2026-10-15' }),
        [DATA_SOURCE_MESSAGES.dateAccessedNotAllowed]
    );
});

test('new data source: journal and APA citation are required', () => {
    assert.deepEqual(
        validateDataSourceSelection({ ...journalArticle, journal_publisher_or_repository: '' }),
        [DATA_SOURCE_MESSAGES.journalRequired]
    );
    assert.deepEqual(
        validateDataSourceSelection({ ...journalArticle, citation_text: ' ' }),
        [DATA_SOURCE_MESSAGES.citationRequired]
    );
    const unpublished = { ...journalArticle, data_source_type_id: '6', publication_year: '' };
    assert.deepEqual(validateDataSourceSelection(unpublished), []);
    assert.deepEqual(
        validateDataSourceSelection({ ...unpublished, journal_publisher_or_repository: '', citation_text: '' }),
        [DATA_SOURCE_MESSAGES.journalRequired, DATA_SOURCE_MESSAGES.citationRequired]
    );
    // Reusing an existing source is not re-validated.
    assert.deepEqual(validateDataSourceSelection({ data_source_id: '12', citation_text: '' }), []);
});

test('publication year: 1900 through next calendar year', () => {
    const yearErrors = year => validateDataSourceSelection({ ...journalArticle, publication_year: year });
    const rangeMessage = `Publication year must be a four-digit year from 1900 to ${currentYear + 1}.`;
    assert.equal(DATA_SOURCE_MESSAGES.yearFormat, rangeMessage);
    assert.deepEqual(yearErrors('1899'), [rangeMessage]);
    assert.deepEqual(yearErrors(String(currentYear + 2)), [rangeMessage]);
    assert.deepEqual(yearErrors('20255'), [rangeMessage]);
    assert.deepEqual(yearErrors('1900'), []);
    assert.deepEqual(yearErrors(String(currentYear)), []);
    assert.deepEqual(yearErrors(String(currentYear + 1)), []);
});

test('legacy sample edit: nothing entered is allowed, partial input is not', () => {
    assert.deepEqual(validateDataSourceSelection({}, { required: false }), []);
    assert.deepEqual(validateDataSourceRules({}, { required: false }), []);
    const partial = { source_title: 'Only a title' };
    assert.deepEqual(
        validateDataSourceSelection(partial, { required: false }),
        validateDataSourceRules(partial, { required: false })
    );
    assert.ok(validateDataSourceSelection(partial, { required: false }).length > 0);
});

test('pre-redesign session keys migrate to the new field names', () => {
    const migrated = migrateLegacyDataSourceFields({
        publication_present: 'yes',
        publication_id_num: '5',
        publication_authors: 'A. Author',
        publication_journal: 'J',
        publication_full_citation_apa: 'Cite',
        publication_pub_source_code: '1',
        publication_year: '2020',
        citation_text: 'Newer value wins',
        location_id: '3'
    });
    assert.deepEqual(migrated, {
        data_source_id: '5',
        authors_or_organization: 'A. Author',
        journal_publisher_or_repository: 'J',
        citation_text: 'Newer value wins',
        data_source_type_id: '1',
        publication_year: '2020',
        location_id: '3'
    });
});

test('save payload drops a year / access date the chosen type does not allow', () => {
    // Unpublished: the year goes, the (optional) access date stays.
    const payload = normalizeDataSourcePayload({
        ...journalArticle,
        data_source_type_id: '8',
        date_accessed: '2026-10-15',
        publication_present: 'yes'
    });
    assert.equal(payload.publication_year, '');
    assert.equal(payload.date_accessed, '2026-10-15');
    assert.equal('publication_present' in payload, false);
    assert.deepEqual(getPublicationInputState(payload).newPublicationErrors, []);

    // Types 1-3 never carry an access date: one typed before switching type is dropped.
    const book = normalizeDataSourcePayload({
        ...journalArticle, data_source_type_id: '2', date_accessed: '2026-10-15'
    });
    assert.equal(book.publication_year, '2025');
    assert.equal(book.date_accessed, '');
    assert.deepEqual(getPublicationInputState(book).newPublicationErrors, []);

    const repository = normalizeDataSourcePayload({
        ...journalArticle, data_source_type_id: '4', date_accessed: '2026-10-15'
    });
    assert.equal(repository.publication_year, '2025');
    assert.equal(repository.date_accessed, '2026-10-15');

    // A reused source is sent as-is: the API ignores its details.
    const reused = normalizeDataSourcePayload({ data_source_id: '9', data_source_type_id: '8', publication_year: '2020' });
    assert.equal(reused.publication_year, '2020');
});

test('publication utilities load before the form handler', async () => {
    const view = await fs.readFile(
        path.join(projectRoot, 'views', 'enter_data_by_form.ejs'),
        'utf8'
    );

    assert.ok(
        view.indexOf('/js/publication-form-utils.js') <
        view.indexOf('/js/form-handler.js')
    );
});

test('dynamically loaded page 2 uses the publication-aware initializer', async () => {
    const handler = await fs.readFile(
        path.join(projectRoot, 'public', 'js', 'form-handler.js'),
        'utf8'
    );
    const definitions = handler.match(/function updatePage2Content\(\)/g) || [];

    assert.equal(definitions.length, 1);
    assert.match(
        handler,
        /async function updatePage2Content\(\)[\s\S]*?await initializeReferenceData\(\);[\s\S]*?syncPage2SectionVisibility\(\);/
    );
});
