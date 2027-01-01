// @vitest-environment jsdom
import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { App } from './App'

beforeEach(() => {
  const data = new Map<string, string>()
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => data.set(key, value), clear: () => data.clear() },
  })
})
afterEach(() => { cleanup(); window.localStorage.clear() })
describe('designer workflow', () => {
  it('updates preview and C# when editing and reordering fields', () => {
    render(<App />)
    fireEvent.click(screen.getByText('Add field'))
    fireEvent.change(screen.getByLabelText('label'), { target: { value: 'First' } })
    fireEvent.click(screen.getByText('Add field'))
    const cards = screen.getAllByRole('article')
    fireEvent.change(within(cards[1]).getByLabelText('label'), { target: { value: 'Second' } })
    fireEvent.click(screen.getByRole('button', { name: 'Move field 2 up' }))
    const html = (screen.getByLabelText('HTML output') as HTMLTextAreaElement).value
    const csharp = (screen.getByLabelText('C# source') as HTMLTextAreaElement).value
    expect(html.indexOf('Second')).toBeLessThan(html.indexOf('First'))
    expect(csharp.indexOf('Second')).toBeLessThan(csharp.indexOf('First'))
    expect(screen.getByTitle('Form preview').getAttribute('srcdoc')).toContain('Second')
  })
  it('does not mutate the form when C# or JSON is invalid, and can save and reopen', () => {
    render(<App />)
    fireEvent.click(screen.getByText('Add field'))
    fireEvent.change(screen.getByLabelText('label'), { target: { value: 'Kept' } })
    fireEvent.click(screen.getByText('Save locally'))
    fireEvent.change(screen.getByLabelText('C# source'), { target: { value: 'new Form { Unknown = 3 }' } })
    fireEvent.click(screen.getByText('Apply C#'))
    expect(screen.getByRole('alert').textContent).toContain('Unknown')
    expect((screen.getByLabelText('HTML output') as HTMLTextAreaElement).value).toContain('Kept')
    fireEvent.change(screen.getByLabelText('JSON source'), { target: { value: '{"fields":[],"unknown":true}' } })
    fireEvent.click(screen.getByText('Import JSON'))
    expect(screen.getByRole('alert').textContent).toContain('$.unknown')
    expect((screen.getByLabelText('HTML output') as HTMLTextAreaElement).value).toContain('Kept')
    fireEvent.click(screen.getByText('Remove'))
    fireEvent.click(screen.getByText('Reopen'))
    expect((screen.getByLabelText('HTML output') as HTMLTextAreaElement).value).toContain('Kept')
  })
  it('applies edited C# into JSON and preview', () => {
    render(<App />)
    fireEvent.change(screen.getByLabelText('C# source'), { target: { value: 'new Form { Fields = new FormField[] { new FormField { Label = "From C#", Type = FormFieldType.Date } } }' } })
    fireEvent.click(screen.getByText('Apply C#'))
    expect((screen.getByLabelText('HTML output') as HTMLTextAreaElement).value).toContain('From C#')
    expect((screen.getByLabelText('JSON source') as HTMLTextAreaElement).value).toContain('"type": 1')
  })
  it('copies the current generated HTML and C# outputs', () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    render(<App />)
    fireEvent.click(screen.getByText('Add field'))
    fireEvent.change(screen.getByLabelText('label'), { target: { value: 'Copied field' } })
    const html = (screen.getByLabelText('HTML output') as HTMLTextAreaElement).value
    const csharp = (screen.getByLabelText('C# source') as HTMLTextAreaElement).value

    fireEvent.click(screen.getByRole('button', { name: 'Copy HTML' }))
    fireEvent.click(screen.getByRole('button', { name: 'Copy C#' }))

    expect(writeText).toHaveBeenNthCalledWith(1, html)
    expect(writeText).toHaveBeenNthCalledWith(2, csharp)
    expect(html).toContain('Copied field')
    expect(csharp).toContain('Copied field')
  })
})
