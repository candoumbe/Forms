import { Field, Form, types, validateForm } from './model'

const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
const attr = (name: string, value: string | number | boolean | null | undefined) =>
  value === null || value === undefined || value === false ? '' : value === true ? ` ${name}` : ` ${name}="${escape(String(value))}"`
function fieldHtml(field: Field, index: number): string {
  const id = `field-${index + 1}`, type = types[field.type]
  const isSelect = type === 'Array' || type === 'Set'
  const inputType: Record<string, string> = { String: field.secret ? 'password' : 'text', Date: 'date', DateTime: 'datetime-local', Time: 'time', Integer: 'number', Number: 'number', Decimal: 'number' }
  const common = attr('id', id) + attr('name', field.name) + attr('required', field.required) +
    attr('disabled', field.enabled === false) + attr('aria-describedby', field.description != null ? `${id}-description` : null)
  let control: string
  if (isSelect) {
    const options = (field.options ?? []).map(option => {
      const value = typeof option.value === 'string' ? option.value : JSON.stringify(option.value)
      return `      <option value="${escape(value)}">${escape(option.label)}</option>`
    }).join('\n')
    control = `    <select${common} multiple>${options ? `\n${options}\n    ` : ''}</select>`
  } else {
    const text = type === 'String', numeric = ['Integer', 'Number', 'Decimal'].includes(type)
    control = `    <input${common}${attr('type', inputType[type])}${attr('placeholder', field.placeholder)}${attr('pattern', text ? field.pattern : null)}${attr('minlength', text ? field.minLength : null)}${attr('maxlength', text ? field.maxLength : null)}${attr('min', numeric ? field.min : null)}${attr('max', numeric ? field.max : null)}${attr('step', type === 'Integer' ? '1' : numeric ? 'any' : null)}>`
  }
  return `  <div>\n    <label for="${id}">${escape(field.label ?? field.name ?? `Field ${index + 1}`)}</label>\n${control}${field.description != null ? `\n    <small id="${id}-description">${escape(field.description)}</small>` : ''}\n  </div>`
}
export function generateHtml(form: Form): string {
  validateForm(form)
  return `<form>\n${form.fields.map(fieldHtml).join('\n')}${form.fields.length ? '\n' : ''}  <button type="submit">Submit</button>\n</form>`
}
