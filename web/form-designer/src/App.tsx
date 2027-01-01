import React, { useState } from 'react'
import { Field, Form, exportJson, importJson, loadForm, parseJson, reorder, saveForm, types, validateForm } from './model'
import { parseCSharp, printCSharp } from './csharp'
import { generateHtml } from './html'
import './style.css'

const initial: Form = { fields: [] }
type FieldKey = keyof Field
const textKeys: FieldKey[] = ['name', 'label', 'description', 'placeholder', 'pattern']
const numberKeys: FieldKey[] = ['minLength', 'maxLength', 'min', 'max', 'minSize', 'maxSize']
const boolKeys: FieldKey[] = ['enabled', 'required', 'secret']
export function App() {
  const [form, setForm] = useState<Form>(initial)
  const [code, setCode] = useState(() => printCSharp(initial))
  const [json, setJson] = useState(() => exportJson(initial))
  const [meta, setMeta] = useState('null')
  const [options, setOptions] = useState<Record<number, string>>({})
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [drag, setDrag] = useState<number | null>(null)

  function attempt(action: () => void) {
    try { action(); setError('') } catch (e) { setError((e as Error).message); setMessage('') }
  }
  function update(next: Form) {
    const checked = validateForm(next)
    setForm(checked)
    setCode(printCSharp(checked))
    setJson(exportJson(checked))
    setMeta(JSON.stringify(checked.meta ?? null, null, 2))
    setOptions({})
    setMessage('')
  }
  function updateField(index: number, patch: Partial<Field>) {
    attempt(() => update({ ...form, fields: form.fields.map((field, i) => i === index ? { ...field, ...patch } : field) }))
  }
  function move(from: number, to: number) { update({ ...form, fields: reorder(form.fields, from, to) }) }
  async function copy(value: string) {
    try { await navigator.clipboard.writeText(value); setMessage('Copied to clipboard'); setError('') }
    catch { setError('Clipboard unavailable; select and copy the output manually.') }
  }
  return <main>
    <header><h1>Forms designer</h1><p>Design a form locally, then copy its HTML or C#.</p></header>
    {error && <div className="notice error" role="alert">{error}</div>}
    {message && <div className="notice" role="status">{message}</div>}
    <div className="layout">
      <section aria-labelledby="designer-heading">
        <div className="section-title"><h2 id="designer-heading">Fields</h2><button onClick={() => update({ ...form, fields: [...form.fields, { type: 0, name: `field${form.fields.length + 1}`, label: 'New field' }] })}>Add field</button></div>
        {form.fields.length === 0 && <p>No fields yet. Add one to get started.</p>}
        {form.fields.map((field, index) => <article className="field-card" key={index}
          onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); if (drag !== null) move(drag, index); setDrag(null) }}>
          <div className="field-heading">
            <span className="drag" draggable onDragStart={() => setDrag(index)} onDragEnd={() => setDrag(null)} title="Drag to reorder" aria-label="Drag to reorder">⠿</span>
            <strong>{field.label || field.name || `Field ${index + 1}`}</strong>
            <div className="actions">
              <button aria-label={`Move field ${index + 1} up`} disabled={index === 0} onClick={() => move(index, index - 1)}>↑</button>
              <button aria-label={`Move field ${index + 1} down`} disabled={index === form.fields.length - 1} onClick={() => move(index, index + 1)}>↓</button>
              <button onClick={() => update({ ...form, fields: form.fields.filter((_, i) => i !== index) })}>Remove</button>
            </div>
          </div>
          <div className="grid">
            <label>Type<select value={field.type} onChange={event => updateField(index, { type: Number(event.target.value) })}>
              {types.map((type, i) => <option value={i} key={type}>{type}</option>)}
            </select></label>
            {textKeys.map(key => <label key={key}>{key}<input value={(field[key] as string | null | undefined) ?? ''} onChange={event => updateField(index, { [key]: event.target.value })} /></label>)}
            {numberKeys.map(key => <label key={key}>{key}<input type="number" value={(field[key] as number | null | undefined) ?? ''} onChange={event => updateField(index, { [key]: event.target.value === '' ? null : Number(event.target.value) })} /></label>)}
            {boolKeys.map(key => <label key={key}>{key}<select value={field[key] == null ? '' : String(field[key])} onChange={event => updateField(index, { [key]: event.target.value === '' ? null : event.target.value === 'true' })}>
              <option value="">Unspecified</option><option value="true">True</option><option value="false">False</option>
            </select></label>)}
          </div>
          {(field.type === 6 || field.type === 7 || field.options != null) && <div className="editor">
            <label>Options (JSON array of {'{ "label", "value" }'})
              <textarea rows={5} value={options[index] ?? JSON.stringify(field.options ?? [], null, 2)} onChange={event => setOptions({ ...options, [index]: event.target.value })} />
            </label>
            <button onClick={() => attempt(() => { const parsed = parseJson(options[index] ?? JSON.stringify(field.options ?? [])); update({ ...form, fields: form.fields.map((f, i) => i === index ? { ...f, options: parsed as Field['options'] } : f) }) })}>Apply options</button>
            <button onClick={() => updateField(index, { options: null })}>Clear options</button>
          </div>}
        </article>)}
        <details><summary>Form metadata (Link JSON)</summary>
          <label>Metadata<textarea rows={6} value={meta} onChange={event => setMeta(event.target.value)} /></label>
          <button onClick={() => attempt(() => update({ ...form, meta: parseJson(meta) as Form['meta'] }))}>Apply metadata</button>
        </details>
      </section>
      <section aria-labelledby="preview-heading">
        <h2 id="preview-heading">Preview</h2>
        <iframe title="Form preview" sandbox="" srcDoc={`<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{font:16px system-ui}form,form div{display:grid;gap:.5rem}form{gap:1rem}input,select,button{font:inherit;max-width:100%;padding:.4rem}</style></head><body>${generateHtml(form)}</body></html>`} />
        <h2>HTML</h2><button onClick={() => void copy(generateHtml(form))}>Copy HTML</button>
        <textarea aria-label="HTML output" readOnly rows={12} value={generateHtml(form)} />
      </section>
    </div>
    <div className="layout outputs">
      <section><h2>C#</h2><p>Edit the supported initializer and apply it to the designer.</p>
        <textarea aria-label="C# source" rows={18} spellCheck={false} value={code} onChange={event => setCode(event.target.value)} />
        <div className="actions"><button onClick={() => attempt(() => { update(parseCSharp(code)); setMessage('C# applied') })}>Apply C#</button><button onClick={() => void copy(code)}>Copy C#</button></div>
      </section>
      <section><h2>JSON and local storage</h2><p>Import or export the serialized form, or save it in this browser.</p>
        <textarea aria-label="JSON source" rows={18} spellCheck={false} value={json} onChange={event => setJson(event.target.value)} />
        <div className="actions">
          <button onClick={() => attempt(() => { update(importJson(json)); setMessage('JSON imported') })}>Import JSON</button>
          <button onClick={() => { setJson(exportJson(form)); setMessage('JSON exported below') }}>Export JSON</button>
          <button onClick={() => void copy(exportJson(form))}>Copy JSON</button>
          <button onClick={() => attempt(() => { saveForm(window.localStorage, form); setMessage('Saved in this browser') })}>Save locally</button>
          <button onClick={() => attempt(() => { update(loadForm(window.localStorage)); setMessage('Saved form reopened') })}>Reopen</button>
        </div>
      </section>
    </div>
  </main>
}
