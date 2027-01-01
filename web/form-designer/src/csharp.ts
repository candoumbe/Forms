import { Form, JsonValue, parseJson, types, validateForm } from './model'

const pascal = (key: string) => key[0].toUpperCase() + key.slice(1)
const quote = (text: string) => JSON.stringify(text)
function literal(value: JsonValue, option = false): string {
  if (value !== null && typeof value === 'object') return `JsonSerializer.Deserialize<object>(${quote(JSON.stringify(value))})`
  if (typeof value === 'number' && option) return `${value}d`
  return JSON.stringify(value)
}
function properties(value: Record<string, unknown>, indent: string, omit: string[] = []): string[] {
  return Object.entries(value).filter(([key]) => !omit.includes(key)).map(([key, val]) =>
    `${indent}${pascal(key)} = ${literal(val as JsonValue)},`)
}
export function printCSharp(form: Form): string {
  validateForm(form)
  const lines = ['new Form', '{']
  if (form.meta === null) lines.push('    Meta = null,')
  else if (form.meta) {
    lines.push('    Meta = new Link', '    {')
    lines.push(...properties(form.meta as Record<string, unknown>, '        ', ['relations', 'template']))
    if (form.meta.relations !== undefined) {
      lines.push(`        Relations = ${form.meta.relations === null ? 'null' : `new string[] { ${form.meta.relations.map(quote).join(', ')} }`},`)
    }
    lines.push('    },')
  }
  lines.push('    Fields = new FormField[]', '    {')
  for (const field of form.fields) {
    lines.push('        new FormField', '        {')
    lines.push(...properties(field as unknown as Record<string, unknown>, '            ', ['type', 'options', 'min', 'max']))
    for (const key of ['min', 'max'] as const) {
      if (field[key] !== undefined) lines.push(`            ${pascal(key)} = ${field[key] === null ? 'null' : `${field[key]}f`},`)
    }
    if (field.options !== undefined) {
      if (field.options === null) lines.push('            Options = null,')
      else {
        lines.push('            Options = new FormFieldOption[]', '            {')
        for (const option of field.options) lines.push(`                new FormFieldOption(${quote(option.label)}, ${literal(option.value, true)}),`)
        lines.push('            },')
      }
    }
    // The Options setter changes Type to Array; assign the intended type last.
    lines.push(`            Type = FormFieldType.${types[field.type]},`, '        },')
  }
  lines.push('    },', '}')
  return lines.join('\n')
}

interface Token { value: string; pos: number; kind: 'string' | 'number' | 'identifier' | 'punct' | 'end' }
class Parser {
  private tokens: Token[] = []
  private index = 0
  private locations = new Map<string, number>()
  constructor(private source: string) {
    const pattern = /\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?[fFdDmM]?|[A-Za-z_][A-Za-z_0-9]*|[{}()[\],.=;<>]/gy
    let pos = 0
    while (pos < source.length) {
      pattern.lastIndex = pos
      const match = pattern.exec(source)
      if (!match) this.errorAt(pos, `unexpected character ${JSON.stringify(source[pos])}`)
      const value = match![0]
      if (!/^\s|^\/[/*]/.test(value)) {
        const kind = value[0] === '"' ? 'string' : /^-?\d/.test(value) ? 'number' : /^[A-Za-z_]/.test(value) ? 'identifier' : 'punct'
        this.tokens.push({ value, pos, kind })
      }
      pos = pattern.lastIndex
    }
    this.tokens.push({ value: '<end>', pos, kind: 'end' })
  }
  private errorAt(pos: number, message: string): never {
    const before = this.source.slice(0, pos), line = before.split('\n').length, column = pos - before.lastIndexOf('\n')
    throw new Error(`C# line ${line}, column ${column}: ${message}`)
  }
  private peek(): Token { return this.tokens[this.index] }
  private take(value?: string): Token {
    const token = this.peek()
    if (value !== undefined && token.value !== value) this.errorAt(token.pos, `expected '${value}', found '${token.value}'`)
    this.index++
    return token
  }
  private maybe(value: string): boolean {
    if (this.peek().value !== value) return false
    this.index++
    return true
  }
  private name(): string {
    const token = this.take()
    if (token.kind !== 'identifier') this.errorAt(token.pos, 'expected a property name')
    return token.value
  }
  private string(): string {
    const token = this.take()
    if (token.kind !== 'string') this.errorAt(token.pos, 'expected a string literal')
    for (let i = 1; i < token.value.length - 1; i++) {
      if (token.value[i] === '\\' && token.value[++i] === '/') this.errorAt(token.pos, "unsupported C# string escape '\\/'")
    }
    try { return JSON.parse(token.value) as string } catch { return this.errorAt(token.pos, 'invalid string escape') }
  }
  private value(path = '$'): unknown {
    const token = this.peek()
    this.locations.set(path, token.pos)
    if (token.kind === 'string') return this.string()
    if (token.kind === 'number') {
      this.take()
      return Number(token.value.replace(/[fFdDmM]$/, ''))
    }
    if (this.maybe('null')) return null
    if (this.maybe('true')) return true
    if (this.maybe('false')) return false
    if (this.maybe('FormFieldType')) {
      this.take('.')
      const name = this.name(), index = types.indexOf(name as typeof types[number])
      if (index < 0) this.errorAt(token.pos, `unsupported FormFieldType '${name}'`)
      return index
    }
    if (this.maybe('LinkRelation')) {
      this.take('.')
      const name = this.name()
      const relations: Record<string, string> = { Self: 'self', First: 'first', Previous: 'previous', Next: 'next', Last: 'last', Search: 'search', Collection: 'collection', CreateForm: 'create-form', EditForm: 'edit-form' }
      if (!Object.hasOwn(relations, name)) this.errorAt(token.pos, `unsupported LinkRelation '${name}'`)
      return relations[name]
    }
    if (this.maybe('JsonSerializer')) {
      if (!/\.options\[\d+\]\.value$/.test(path)) this.errorAt(token.pos, 'JSON deserialization is supported only for option values')
      this.take('.'); this.take('Deserialize'); this.take('<'); this.take('object'); this.take('>'); this.take('(')
      const text = this.string()
      this.take(')')
      try { return parseJson(text) } catch (error) { return this.errorAt(token.pos, `invalid JSON option value: ${(error as Error).message}`) }
    }
    if (this.maybe('new')) {
      const type = this.name()
      if (this.maybe('[')) {
        this.take(']'); this.take('{')
        const values: unknown[] = []
        while (!this.maybe('}')) {
          if (type === 'string' && this.peek().kind !== 'string' && this.peek().value !== 'LinkRelation') this.errorAt(this.peek().pos, 'expected a string or LinkRelation')
          if ((type === 'FormField' || type === 'FormFieldOption') && (this.peek().value !== 'new' || this.tokens[this.index + 1]?.value !== type)) this.errorAt(this.peek().pos, `expected new ${type}`)
          values.push(this.value(`${path}[${values.length}]`))
          if (!this.maybe(',')) { this.take('}'); break }
        }
        if (!['FormField', 'FormFieldOption', 'string'].includes(type)) this.errorAt(token.pos, `unsupported array type '${type}'`)
        return values
      }
      if (type === 'FormFieldOption') {
        this.take('('); const label = this.string(); this.take(',')
        const option = this.peek()
        if (!['string', 'number'].includes(option.kind) && !['null', 'true', 'false', 'JsonSerializer'].includes(option.value)) this.errorAt(option.pos, 'unsupported option value')
        const value = this.value(`${path}.value`); this.take(')')
        return { label, value }
      }
      if (!['Form', 'FormField', 'Link'].includes(type)) this.errorAt(token.pos, `unsupported constructor '${type}'`)
      if (this.maybe('(')) this.take(')')
      this.take('{')
      const allowed: Record<string, string[]> = {
        Form: ['Fields', 'Meta'],
        FormField: ['Type', 'Name', 'Label', 'Description', 'Placeholder', 'Pattern', 'Enabled', 'Required', 'Secret', 'MinLength', 'MaxLength', 'Min', 'Max', 'MinSize', 'MaxSize', 'Options'],
        Link: ['Href', 'Relations', 'Method', 'Title'],
      }
      const result: Record<string, unknown> = type === 'Form' ? { fields: [] } : type === 'FormField' ? { type: 0 } : {}
      const seen = new Set<string>()
      while (!this.maybe('}')) {
        const propertyToken = this.peek(), prop = this.name()
        if (!allowed[type].includes(prop)) this.errorAt(propertyToken.pos, `unsupported ${type} property '${prop}'`)
        if (seen.has(prop)) this.errorAt(propertyToken.pos, `duplicate property '${prop}'`)
        seen.add(prop)
        this.take('=')
        const propValue = this.peek()
        if (type === 'FormField' && prop === 'Type' && propValue.value !== 'FormFieldType' && propValue.value !== '0') this.errorAt(propValue.pos, 'Type requires a FormFieldType member')
        if (type === 'FormField' && ['MinLength', 'MaxLength', 'MinSize', 'MaxSize'].includes(prop) && propValue.kind === 'number' && /[.eEfFdDmM]/.test(propValue.value)) this.errorAt(propValue.pos, `${prop} requires an integer literal`)
        if (type === 'FormField' && ['Min', 'Max'].includes(prop) && propValue.kind === 'number' && (/[dDmM]$/.test(propValue.value) || (/[.eE]/.test(propValue.value) && !/[fF]$/.test(propValue.value)))) this.errorAt(propValue.pos, `${prop} requires a float literal (suffix f)`)
        const key = prop[0].toLowerCase() + prop.slice(1)
        const value = this.value(`${path}.${key}`)
        result[key] = value
        if (type === 'FormField' && prop === 'Options') result.type = 6
        if (!this.maybe(',')) { this.take('}'); break }
      }
      return result
    }
    return this.errorAt(token.pos, `unsupported expression '${token.value}'`)
  }
  parse(): Form {
    const start = this.peek()
    if (start.value !== 'new' || this.tokens[this.index + 1]?.value !== 'Form') this.errorAt(start.pos, "expected 'new Form'")
    const value = this.value()
    this.maybe(';')
    if (this.peek().kind !== 'end') this.errorAt(this.peek().pos, `unexpected '${this.peek().value}'`)
    try { return validateForm(value) } catch (error) {
      const message = (error as Error).message, path = message.split(':', 1)[0]
      return this.errorAt(this.locations.get(path) ?? start.pos, message)
    }
  }
}
export function parseCSharp(source: string): Form { return new Parser(source).parse() }
