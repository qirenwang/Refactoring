'use strict';

// Page 4 ("Additional Sampling Information") has two reference-backed
// dropdowns in each soil section: Soil Texture Classification and Soil
// Texture Method. The form pages are cloned from <template> elements, and the
// reference lists can only be applied to selects that are already in the
// document, so page 4 has to ask for them when it is cloned. Without that the
// two dropdowns showed only their placeholder until page 5 loaded (reported by
// a tester on 14 Dec 2026).
//
// The wiring in form-handler.js is exercised by running the real functions in
// a sandbox with a minimal stand-in for the document, as
// test/defer-location-save.client.test.js does.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const projectRoot = path.resolve(__dirname, '..');
const read = relativePath => fs.readFileSync(path.join(projectRoot, relativePath), 'utf8');
const source = read('public/js/form-handler.js');

// Source of a function declared at the given indentation: from its signature
// to the closing brace at that same indentation. form-handler.js has two
// functions called loadAndAppendNextPage; the one the Continue buttons use is
// nested (four spaces) inside the DOMContentLoaded handler.
function functionSource(signature, indent = '') {
    const start = source.indexOf(`\n${indent}${signature}`);
    assert.ok(start >= 0, `missing ${JSON.stringify(indent + signature)}`);
    const end = source.indexOf(`\n${indent}}\n`, start + 1);
    assert.ok(end > start, `unterminated ${signature}`);
    return source.slice(start + 1, end + indent.length + 2);
}

// ---------- page 4 asks for the reference lists when it is cloned ----------

// Runs the nested loadAndAppendNextPage(pageNumber) and returns the calls it
// made, in order. The reference fill is recorded together with whether the
// new page was already in the document at that moment.
function loadPage(pageNumber, { isPageInitialLoad = false } = {}) {
    const calls = [];
    const inDocument = new Set();
    const page = {
        id: `form-page${pageNumber}`,
        classList: { add() {} },
        scrollIntoView() {}
    };
    const container = { appendChild(node) { inDocument.add(node); } };
    const document = {
        createElement: () => ({ remove() {}, appendChild() {} }),
        querySelector: selector => (selector === '.form-pages-container' ? container : null),
        getElementById(id) {
            if (id === `template-form-page${pageNumber}`) {
                return { content: { cloneNode: () => page } };
            }
            return id === page.id && inDocument.has(page) ? page : null;
        }
    };
    const context = vm.createContext({
        document,
        console: { error(...args) { calls.push(`error: ${args.join(' ')}`); } },
        isPageInitialLoad,
        clearFormFieldsInPage: () => calls.push('clearFormFieldsInPage'),
        fillFormFieldsInPage: () => calls.push('fillFormFieldsInPage'),
        updatePage2Content: () => calls.push('updatePage2Content'),
        updateFormPage5Sections: () => calls.push('updateFormPage5Sections'),
        initializeReferenceData: () => calls.push(
            inDocument.has(page) ? 'initializeReferenceData (page in document)' : 'initializeReferenceData (too early)'
        )
    });
    vm.runInContext(functionSource('function loadAndAppendNextPage(pageNumber) {', '    '), context);
    context.loadAndAppendNextPage(pageNumber);
    return calls;
}

test('loading page 4 fills its reference-backed dropdowns once the page is in the document', () => {
    for (const isPageInitialLoad of [false, true]) {
        const calls = loadPage(4, { isPageInitialLoad });
        assert.deepEqual(
            calls.filter(call => call.startsWith('initializeReferenceData')),
            ['initializeReferenceData (page in document)'],
            `isPageInitialLoad=${isPageInitialLoad}: ${JSON.stringify(calls)}`
        );
        assert.deepEqual(calls.filter(call => call.startsWith('error')), []);
    }
});

test('the stored values are put back before the reference lists are applied', () => {
    // fillFormFieldsInPage runs while the dropdowns are still empty; the
    // reference fill then restores the selection from the form state (see
    // populateSelectOptions below), so it has to come second.
    const calls = loadPage(4);
    assert.ok(calls.indexOf('fillFormFieldsInPage') >= 0, JSON.stringify(calls));
    assert.ok(
        calls.indexOf('fillFormFieldsInPage') < calls.indexOf('initializeReferenceData (page in document)'),
        JSON.stringify(calls)
    );
});

test('page 2 still gets its reference-backed controls when it is cloned', () => {
    assert.ok(loadPage(2).includes('updatePage2Content'));
    assert.match(
        functionSource('async function updatePage2Content() {'),
        /await initializeReferenceData\(\);/
    );
});

// ---------- what the reference fill puts into the two dropdowns ----------

const referenceData = {
    units: [],
    soilTextures: [
        { SoilTextureUniqueID: 1, SoilTexture_Code: 'Sand' },
        { SoilTextureUniqueID: 2, SoilTexture_Code: 'Loamy sand' },
        { SoilTextureUniqueID: 3, SoilTexture_Code: 'Sandy loam' }
    ],
    methods: [
        { MethodsUniqueID: 2, MethodType: 'Polymer', AppliesTo_MP: 1, AppliesTo_Debris: 1, AppliesTo_SoilType: null, Method_Code: 'Raman', Method_Label: 'Raman Spectroscopy' },
        { MethodsUniqueID: 11, MethodType: 'SoilTexture', AppliesTo_MP: null, AppliesTo_Debris: null, AppliesTo_SoilType: 1, Method_Code: 'By_Feel', Method_Label: 'Soil texture by feel' },
        { MethodsUniqueID: 12, MethodType: 'SoilTexture', AppliesTo_MP: null, AppliesTo_Debris: null, AppliesTo_SoilType: 1, Method_Code: 'Jar_Test', Method_Label: 'Soil texture by jar test' },
        { MethodsUniqueID: 13, MethodType: 'Percent', AppliesTo_MP: 1, AppliesTo_Debris: 1, AppliesTo_SoilType: null, Method_Code: 'By_mass', Method_Label: 'Percent calculation based on dry mass' }
    ]
};

// A <select> reduced to what populateSelectOptions touches. As in a browser,
// assigning a value that no option carries leaves nothing selected.
function fakeSelect(name, dataset = {}) {
    let value = '';
    const select = {
        name,
        dataset,
        options: [],
        appendChild(option) { this.options.push(option); },
        set innerHTML(html) {
            const placeholder = /^<option value="">(.*)<\/option>$/.exec(html);
            assert.ok(placeholder, `unexpected markup: ${html}`);
            this.options = [{ value: '', textContent: placeholder[1], dataset: {} }];
            value = '';
        },
        get value() { return value; },
        set value(next) {
            value = this.options.some(option => String(option.value) === String(next)) ? String(next) : '';
        }
    };
    return select;
}

function optionList(select) {
    return select.options.map(option => [String(option.value), option.textContent]);
}

// Runs populateReferenceDrivenControls() over the page-4 selects of both soil
// sections (the classes and data attributes are the ones formpage4.ejs uses).
function page4Sandbox(formData = {}) {
    const textureSelects = [fakeSelect('soil_texture'), fakeSelect('soil_texture')];
    const methodSelects = [
        fakeSelect('soil_texture_method', { methodType: 'SoilTexture', appliesTo: 'SoilType' }),
        fakeSelect('soil_texture_method', { methodType: 'SoilTexture', appliesTo: 'SoilType' })
    ];
    const bySelector = {
        '.soil-texture-select': textureSelects,
        'select[data-method-type]': methodSelects
    };
    const context = vm.createContext({
        document: {
            querySelectorAll: selector => bySelector[selector] || [],
            querySelector: () => null,
            createElement: () => ({ value: '', textContent: '', dataset: {} })
        },
        console,
        referenceDataCache: referenceData,
        formData,
        updateDetailSectionOptions() {},
        populateDataSourceTypeSelect() {},
        updateSampleAmountUnits() {},
        restoreDetailRowsFromFormData() {}
    });
    vm.runInContext([
        functionSource('function getMethodOptions(methodType, appliesTo) {'),
        functionSource('function populateSelectOptions(select, options, placeholder) {'),
        functionSource('function populateReferenceDrivenControls() {')
    ].join('\n'), context);
    return { context, textureSelects, methodSelects };
}

test('the reference fill lists every soil texture class and only the soil-texture methods', () => {
    const { context, textureSelects, methodSelects } = page4Sandbox();
    context.populateReferenceDrivenControls();

    for (const select of textureSelects) {
        assert.deepEqual(optionList(select), [
            ['', '-- Select Soil Texture --'],
            ['1', 'Sand'],
            ['2', 'Loamy sand'],
            ['3', 'Sandy loam']
        ]);
    }
    for (const select of methodSelects) {
        assert.deepEqual(optionList(select), [
            ['', '-- Select Method --'],
            ['11', 'Soil texture by feel'],
            ['12', 'Soil texture by jar test']
        ]);
    }
});

test('a later reference fill keeps what the user selected on page 4', () => {
    // The lists are applied again when page 5 loads; a class and a method
    // chosen on page 4 must still be selected afterwards.
    const { context, textureSelects, methodSelects } = page4Sandbox();
    context.populateReferenceDrivenControls();
    textureSelects[1].value = '3';
    methodSelects[1].value = '12';

    context.populateReferenceDrivenControls();

    assert.equal(textureSelects[1].value, '3');
    assert.equal(methodSelects[1].value, '12');
    assert.equal(textureSelects[1].options.length, 4, 'options are replaced, not appended twice');
    assert.equal(methodSelects[1].options.length, 3);
});

test('the reference fill restores a selection held in the form state', () => {
    // When page 4 is cloned, the stored values cannot be shown until the
    // options exist; the fill takes them from the form state.
    const { context, textureSelects, methodSelects } = page4Sandbox({
        soil_texture: '2',
        soil_texture_method: '11'
    });
    context.populateReferenceDrivenControls();

    for (const select of textureSelects) assert.equal(select.value, '2');
    for (const select of methodSelects) assert.equal(select.value, '11');
});

test('a stored class that is no longer in the list stays selectable', () => {
    // The database keeps a copy of the class label, so a class renamed in the
    // reference table comes back to Edit My Data as a value no option has.
    // Without an option for it the dropdown would be empty, and saving page 4
    // again would blank the stored class.
    const { context, textureSelects, methodSelects } = page4Sandbox({ soil_texture: 'Peat' });
    context.populateReferenceDrivenControls();

    for (const select of textureSelects) {
        assert.equal(select.value, 'Peat');
        assert.deepEqual(optionList(select).at(-1), ['Peat', 'Peat (no longer in the list)']);
        assert.equal(select.options.length, 5);
    }
    // The methods are not touched by this.
    for (const select of methodSelects) assert.equal(select.options.length, 3);

    // It survives the next fill while it is still the selected value ...
    context.populateReferenceDrivenControls();
    assert.equal(textureSelects[1].value, 'Peat');
    assert.equal(textureSelects[1].options.length, 5);

    // ... and goes once the user has chosen a class from the list.
    context.formData.soil_texture = '3';
    textureSelects[0].value = '3';
    textureSelects[1].value = '3';
    context.populateReferenceDrivenControls();
    for (const select of textureSelects) {
        assert.equal(select.value, '3');
        assert.equal(select.options.length, 4);
    }
});

test('a class from the list never gets the extra option', () => {
    const { context, textureSelects } = page4Sandbox({ soil_texture: '2' });
    context.populateReferenceDrivenControls();
    context.populateReferenceDrivenControls();
    for (const select of textureSelects) {
        assert.equal(select.value, '2');
        assert.equal(select.options.length, 4);
        assert.ok(select.options.every(option => !/no longer in the list/.test(option.textContent)));
    }
});

// ---------- the view carries the hooks the reference fill looks for ----------

test('both soil sections of page 4 carry the dropdown hooks', () => {
    const view = read('views/data_forms/formpage4.ejs');
    const section = id => {
        const start = view.indexOf(`id="${id}"`);
        assert.ok(start >= 0, `missing section ${id}`);
        const end = view.indexOf('media-specific-section', start);
        return view.slice(start, end >= 0 ? end : undefined);
    };
    for (const id of ['sediment-section', 'terrestrial-soil-section']) {
        const markup = section(id);
        assert.match(markup, /<select name="soil_texture" class="form-select soil-texture-select">/, id);
        assert.match(
            markup,
            /<select name="soil_texture_method" class="[^"]*" data-method-type="SoilTexture" data-applies-to="SoilType">/,
            id
        );
    }
});
