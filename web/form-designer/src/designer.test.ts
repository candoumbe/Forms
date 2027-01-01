import { describe, expect, it } from 'vitest'
import { exportJson, importJson, loadForm, reorder, saveForm, types, type Form } from './model'
import { parseCSharp, printCSharp } from './csharp'
import { generateHtml } from './html'

const example: Form = {
  meta: { href: '/forms/{id}', relations: ['self', 'edit-form'], method: 'GET', title: 'Form', template: true },
  fields: [
    { type: 0, name: 'email', label: 'Email <address>', required: true, minLength: 2, maxLength: 30, pattern: '.+@.+', description: 'Contact & reply' },
    { type: 7, name: 'choices', options: [{ label: 'A & B', value: 'a"b' }, { label: 'Nested', value: { enabled: true, items: [1, null] } }], minSize: 1, maxSize: 2 },
    { type: 4, name: 'amount', min: -2.5, max: 42, enabled: false },
  ],
}
describe('form representations', () => {
  it('round-trips the initializer including nested option JSON and Set after Options', () => {
    const code = printCSharp(example)
    expect(code).toContain('JsonSerializer.Deserialize<object>')
    expect(code.indexOf('Options =')).toBeLessThan(code.indexOf('Type = FormFieldType.Set'))
    const parsed = parseCSharp(code)
    expect(parsed.fields).toEqual(example.fields)
    expect(parsed.meta).toEqual(example.meta)
  })
  it('supports all field enum values and models the Options setter in source order', () => {
    for (const [type, name] of types.entries()) {
      expect(parseCSharp(printCSharp({ fields: [{ type }] })).fields[0].type).toBe(type)
      expect(printCSharp({ fields: [{ type }] })).toContain(`FormFieldType.${name}`)
    }
    expect(parseCSharp('new Form { Fields = new FormField[] { new FormField { Type = FormFieldType.Set, Options = new FormFieldOption[] { new FormFieldOption("x", 1) } } } }').fields[0].type).toBe(6)
  })
  it('reports unsupported or invalid C# with source locations', () => {
    expect(() => parseCSharp('new Form {\n  Bogus = 1\n}')).toThrow(/line 2, column 3: unsupported Form property 'Bogus'/)
    expect(() => parseCSharp('new Form {\n Fields = new FormField[] { new FormField { MinLength = -1 } }\n}')).toThrow(/line 2.*fields\[0\]\.minLength/)
    expect(() => parseCSharp('new Form { Fields = new FormField[] { new FormField { Type = 2 } } }')).toThrow(/requires a FormFieldType/)
    expect(() => parseCSharp('new Form { Fields = new FormField[] { new FormField { Options = new FormFieldOption[] { new FormFieldOption("x", Run()) } } } }')).toThrow(/unsupported option value/)
    expect(() => parseCSharp('new Form { Fields = new string[] { new FormField {} } }')).toThrow(/expected a string/)
    expect(() => parseCSharp('new FormBuilder<Model>().Build()')).toThrow(/expected 'new Form'/)
  })
  it('exports type after options for the C# setter and imports all data', () => {
    const json = exportJson(example)
    expect(json.indexOf('"options"')).toBeLessThan(json.indexOf('"type": 7'))
    expect(importJson(json)).toEqual(example)
  })
  it('rejects unknown, duplicate, malformed and lossy properties with paths', () => {
    expect(() => importJson('{"fields":[{"type":0,"unknown":1}]}')).toThrow('$.fields[0].unknown')
    expect(() => importJson('{"fields":[],"fields":[]}')).toThrow('$.fields: duplicate')
    expect(() => importJson('{"fields":[{"type":6,"options":[{"label":"x","value":{"x":1,"x":2}}]}]}')).toThrow('$.fields[0].options[0].value.x')
    expect(() => importJson('{"fields":[{"type":0,"options":[{"label":"x","value":1}]}]}')).toThrow('$.fields[0].options')
    expect(() => importJson('{"fields":[{"type":99}]}')).toThrow('$.fields[0].type')
    expect(() => importJson('{"fields":[{"type":6,"options":[{"label":"x","value":9007199254740993}]}]}')).toThrow('$.fields[0].options[0].value')
    expect(() => importJson('{"fields":[],"meta":{"href":"/x","template":true}}')).toThrow('$.meta.template')
    expect(() => importJson('{"fields":[],"meta":{"relations":null}}')).toThrow('$.meta.relations')
    expect(() => importJson('{')).toThrow('JSON:')
  })
  it('reorders without mutating the source and handles boundaries', () => {
    const list = ['one', 'two', 'three']
    expect(reorder(list, 0, 2)).toEqual(['two', 'three', 'one'])
    expect(reorder(list, 2, 0)).toEqual(['three', 'one', 'two'])
    expect(reorder(list, -1, 1)).toEqual(list)
    expect(list).toEqual(['one', 'two', 'three'])
  })
  it('persists a versioned form and rejects broken or unsupported saves', () => {
    const data = new Map<string, string>()
    const storage = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value) } }
    expect(() => loadForm(storage)).toThrow('No saved form')
    saveForm(storage, example)
    expect(loadForm(storage)).toEqual(example)
    storage.setItem('forms-designer:v1', '{"version":2,"form":{"fields":[]}}')
    expect(() => loadForm(storage)).toThrow('$.version')
    storage.setItem('forms-designer:v1', '{"version":1,"form":{"fields":[{"type":100}]}}')
    expect(() => loadForm(storage)).toThrow('$.fields[0].type')
  })
})
describe('HTML output', () => {
  it('escapes content, emits accessible input and multiple select attributes, and respects ordering', () => {
    const html = generateHtml(example)
    expect(html).toContain('<label for="field-1">Email &lt;address&gt;</label>')
    expect(html).toContain('required aria-describedby="field-1-description" type="text"')
    expect(html).toContain('minlength="2" maxlength="30"')
    expect(html).toContain('<option value="a&quot;b">A &amp; B</option>')
    expect(html).toContain('<select id="field-2" name="choices" multiple>')
    expect(html).toContain('disabled type="number" min="-2.5" max="42" step="any"')
    expect(html.indexOf('name="email"')).toBeLessThan(html.indexOf('name="choices"'))
  })
  it('maps supported input types and keeps script-looking labels inert', () => {
    const html = generateHtml({ fields: types.map((_, type) => ({ type, label: '<script>alert(1)</script>' })) })
    for (const expected of ['text', 'date', 'datetime-local', 'number', 'time']) expect(html).toContain(`type="${expected}"`)
    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;script&gt;')
  })
})
