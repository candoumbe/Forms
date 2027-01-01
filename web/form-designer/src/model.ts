export const types = ['String', 'Date', 'DateTime', 'Integer', 'Number', 'Decimal', 'Array', 'Set', 'Time'] as const
export type FieldType = typeof types[number]
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue }
export interface FieldOption { label: string; value: JsonValue }
export interface Field {
  type: number
  name?: string | null
  label?: string | null
  description?: string | null
  placeholder?: string | null
  pattern?: string | null
  enabled?: boolean | null
  required?: boolean | null
  secret?: boolean | null
  minLength?: number | null
  maxLength?: number | null
  min?: number | null
  max?: number | null
  minSize?: number | null
  maxSize?: number | null
  options?: FieldOption[] | null
}
export interface Link {
  href?: string | null
  relations?: string[] | null
  method?: string | null
  title?: string | null
  template?: boolean | null
}
export interface Form { fields: Field[]; meta?: Link | null }

const fieldStrings = ['name', 'label', 'description', 'placeholder', 'pattern']
const fieldBooleans = ['enabled', 'required', 'secret']
const fieldIntegers = ['minLength', 'maxLength', 'minSize', 'maxSize']
const fieldNumbers = ['min', 'max']
const own = (value: object, key: string) => Object.prototype.hasOwnProperty.call(value, key)
function fail(path: string, message: string): never { throw new Error(`${path}: ${message}`) }
function object(value: unknown, path: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fail(path, 'expected an object')
  return value as Record<string, unknown>
}
function keys(value: Record<string, unknown>, allowed: string[], path: string) {
  for (const key of Object.keys(value)) if (!allowed.includes(key)) fail(`${path}.${key}`, 'unknown property')
}
function nullable(value: unknown, kind: string, path: string) {
  if (value !== null && typeof value !== kind) fail(path, `expected ${kind} or null`)
}
function jsonValue(value: unknown, path: string): asserts value is JsonValue {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return
  if (typeof value === 'number' && Number.isFinite(value) && (!Number.isInteger(value) || Number.isSafeInteger(value))) return
  if (Array.isArray(value)) { value.forEach((v, i) => jsonValue(v, `${path}[${i}]`)); return }
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    for (const [k, v] of Object.entries(value)) jsonValue(v, `${path}.${k}`)
    return
  }
  fail(path, 'expected a JSON-compatible value')
}

export function validateForm(input: unknown): Form {
  const form = object(input, '$')
  keys(form, ['fields', 'meta'], '$')
  if (!Array.isArray(form.fields)) fail('$.fields', 'expected an array')
  form.fields.forEach((item, index) => {
    const path = `$.fields[${index}]`
    const field = object(item, path)
    keys(field, ['type', 'options', ...fieldStrings, ...fieldBooleans, ...fieldIntegers, ...fieldNumbers], path)
    if (!Number.isInteger(field.type) || (field.type as number) < 0 || (field.type as number) >= types.length) fail(`${path}.type`, 'expected a supported numeric FormFieldType (0–8)')
    for (const key of fieldStrings) if (own(field, key)) nullable(field[key], 'string', `${path}.${key}`)
    for (const key of fieldBooleans) if (own(field, key)) nullable(field[key], 'boolean', `${path}.${key}`)
    for (const key of [...fieldIntegers, ...fieldNumbers]) {
      if (!own(field, key) || field[key] === null) continue
      const n = field[key]
      if (typeof n !== 'number' || !Number.isFinite(n)) fail(`${path}.${key}`, 'expected a finite number or null')
      if (Number.isInteger(n) && !Number.isSafeInteger(n)) fail(`${path}.${key}`, 'integer exceeds the safe JSON precision')
      if (fieldIntegers.includes(key) && (!Number.isInteger(n) || n < 0 || n > 2147483647)) fail(`${path}.${key}`, 'expected a non-negative 32-bit integer')
      if (fieldNumbers.includes(key) && Math.abs(n) > 3.4028234663852886e38) fail(`${path}.${key}`, 'outside the C# float range')
    }
    if (own(field, 'options') && field.options !== null) {
      if (!Array.isArray(field.options)) fail(`${path}.options`, 'expected an array or null')
      if (field.type !== 6 && field.type !== 7) fail(`${path}.options`, 'options require Array or Set type')
      field.options.forEach((option, i) => {
        const p = `${path}.options[${i}]`, o = object(option, p)
        keys(o, ['label', 'value'], p)
        if (typeof o.label !== 'string') fail(`${p}.label`, 'expected a string')
        if (!own(o, 'value')) fail(`${p}.value`, 'required property')
        jsonValue(o.value, `${p}.value`)
      })
    }
  })
  if (form.meta != null) {
    const meta = object(form.meta, '$.meta')
    keys(meta, ['href', 'relations', 'method', 'title', 'template'], '$.meta')
    for (const key of ['href', 'method', 'title']) if (own(meta, key)) nullable(meta[key], 'string', `$.meta.${key}`)
    if (own(meta, 'relations')) {
      if (!Array.isArray(meta.relations) || meta.relations.some(x => typeof x !== 'string')) fail('$.meta.relations', 'expected an array of strings (Link converts null to an empty array)')
      if (new Set(meta.relations).size !== meta.relations.length) fail('$.meta.relations', 'duplicate relations are not preserved by Link')
    }
    if (own(meta, 'template')) {
      nullable(meta.template, 'boolean', '$.meta.template')
      const computed = meta.href == null ? null : /\{[^{}]+\}/.test(meta.href as string)
      if (meta.template !== computed) fail('$.meta.template', 'must match the value computed from href')
    }
  }
  const result = structuredClone(form) as unknown as Form
  if (result.meta) {
    if (result.meta.href == null) delete result.meta.template
    else result.meta.template = /\{[^{}]+\}/.test(result.meta.href)
  }
  return result
}
export function parseJson(text: string): unknown {
  let parsed: unknown
  try { parsed = JSON.parse(text) } catch (error) { throw new Error(`JSON: ${(error as Error).message}`) }
  let pos = 0
  const whitespace = () => { while (/\s/.test(text[pos] ?? '') && pos < text.length) pos++ }
  const string = () => {
    const start = pos++
    while (pos < text.length) {
      if (text[pos] === '\\') { pos += 2; continue }
      if (text[pos++] === '"') break
    }
    return JSON.parse(text.slice(start, pos)) as string
  }
  const visit = (path: string): void => {
    whitespace()
    if (text[pos] === '{') {
      pos++; whitespace()
      const seen = new Set<string>()
      while (text[pos] !== '}') {
        const key = string(), child = `${path}.${key}`
        if (seen.has(key)) fail(child, 'duplicate property')
        seen.add(key); whitespace(); pos++; visit(child); whitespace()
        if (text[pos] !== ',') break
        pos++; whitespace()
      }
      pos++
    } else if (text[pos] === '[') {
      pos++; whitespace()
      let index = 0
      while (text[pos] !== ']') {
        visit(`${path}[${index++}]`); whitespace()
        if (text[pos] !== ',') break
        pos++; whitespace()
      }
      pos++
    } else if (text[pos] === '"') string()
    else while (pos < text.length && !/[\s,\]}]/.test(text[pos])) pos++
  }
  visit('$')
  return parsed
}
export function importJson(text: string): Form { return validateForm(parseJson(text)) }
export function exportJson(form: Form): string {
  const checked = validateForm(form)
  // FormField.Options sets Type to Array, so Type must be deserialized last.
  return JSON.stringify({ ...checked, fields: checked.fields.map(({ type, ...field }) => ({ ...field, type })) }, null, 2)
}
export function reorder<T>(items: T[], from: number, to: number): T[] {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= items.length || to >= items.length) return [...items]
  const result = [...items], [item] = result.splice(from, 1)
  result.splice(to, 0, item)
  return result
}
const storageKey = 'forms-designer:v1'
export function saveForm(storage: Pick<Storage, 'setItem'>, form: Form): void {
  storage.setItem(storageKey, JSON.stringify({ version: 1, form: validateForm(form) }))
}
export function loadForm(storage: Pick<Storage, 'getItem'>): Form {
  const text = storage.getItem(storageKey)
  if (text === null) throw new Error('No saved form found')
  let data: unknown
  try { data = parseJson(text) } catch (error) { throw new Error(`Saved form: ${(error as Error).message}`) }
  const envelope = object(data, '$')
  keys(envelope, ['version', 'form'], '$')
  if (envelope.version !== 1) fail('$.version', 'unsupported saved form version')
  return validateForm(envelope.form)
}
