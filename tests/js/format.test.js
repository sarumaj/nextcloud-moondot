// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest'
import * as format from '../../src/markdown/format.js'

/**
 * Applies an edit to a text written with `«` and `»` marking the selection (`|` a cursor),
 * and gives the result written the same way.
 */
function run(marked, name, ...args) {
	const cursor = marked.indexOf('|')
	const text = marked.replace(/[«»|]/g, '')
	const range = cursor >= 0 ? { from: cursor, to: cursor } : { from: marked.indexOf('«'), to: marked.indexOf('»') - 1 }
	const { changes, selection } = format[name](text, range, ...args)
	const result = text.slice(0, changes.from) + changes.insert + text.slice(changes.to)
	const { anchor, head } = selection
	if (anchor === head) {
		return result.slice(0, anchor) + '|' + result.slice(anchor)
	}
	return result.slice(0, anchor) + '«' + result.slice(anchor, head) + '»' + result.slice(head)
}

describe('inline formats', () => {
	it('wrap the selection and select it', () => {
		expect(run('a «word» b', 'toggleInline', '**')).toBe('a **«word»** b')
		expect(run('a «word» b', 'toggleInline', '~~')).toBe('a ~~«word»~~ b')
		expect(run('a «word» b', 'toggleInline', '`')).toBe('a `«word»` b')
	})

	it('insert the placeholder without a selection', () => {
		expect(run('a | b', 'toggleInline', '**')).toBe('a **«bold text»** b')
		expect(run('|', 'toggleInline', '*')).toBe('*«italic text»*')
		expect(run('|', 'toggleInline', '~~')).toBe('~~«strikethrough text»~~')
		expect(run('|', 'toggleInline', '`')).toBe('`«code»`')
	})

	it('take the mark away again, inside or around the selection', () => {
		expect(run('a «**word**» b', 'toggleInline', '**')).toBe('a «word» b')
		expect(run('a **«word»** b', 'toggleInline', '**')).toBe('a «word» b')
		expect(run('a *«word»* b', 'toggleInline', '*')).toBe('a «word» b')
	})

	it('do not take bold for italic', () => {
		expect(run('a **«word»** b', 'toggleInline', '*')).toBe('a ***«word»*** b')
		expect(run('a «**word**» b', 'toggleInline', '*')).toBe('a *«**word**»* b')
	})
})

describe('line formats', () => {
	it('make headings and take them away', () => {
		expect(run('Title|', 'heading', 2)).toBe('## Title|')
		expect(run('# Title|', 'heading', 2)).toBe('## Title|')
		expect(run('## Title|', 'heading', 2)).toBe('Title|')
		expect(run('|', 'heading', 1)).toBe('#|')
	})

	it('make lists of every selected line', () => {
		expect(run('«one\ntwo»', 'bulletList')).toBe('«- one\n- two»')
		expect(run('«- one\n- two»', 'bulletList')).toBe('«one\ntwo»')
		expect(run('«one\n- two»', 'orderedList')).toBe('«1. one\n2. two»')
		expect(run('«1. one\n2. two»', 'orderedList')).toBe('«one\ntwo»')
	})

	it('make task lists, then tick them', () => {
		expect(run('«one\n- two»', 'taskList')).toBe('«- [ ] one\n- [ ] two»')
		expect(run('«- [ ] one\n- [x] two»', 'taskList')).toBe('«- [x] one\n- [ ] two»')
	})

	it('quote and unquote', () => {
		expect(run('«one\ntwo»', 'quote')).toBe('«> one\n> two»')
		expect(run('«> one\n> two»', 'quote')).toBe('«one\ntwo»')
	})

	it('work on an empty first line', () => {
		expect(run('|\nabc', 'heading', 1)).toBe('#|\nabc')
		expect(format.lineRange('\nabc', { from: 0, to: 0 })).toEqual({ start: 0, end: 0, lines: [''] })
	})

	it('take whole lines, not a line the selection only touches at its start', () => {
		expect(run('a\n«b\n»c', 'bulletList')).toBe('a\n«- b»\nc')
		expect(run('one t|wo', 'bulletList')).toBe('- one t|wo')
	})
})

describe('inserts', () => {
	it('links and images select their text', () => {
		expect(run('see «this»', 'link')).toBe('see [«this»](https://)')
		expect(run('|', 'link')).toBe('[«link text»](https://)')
		expect(run('|', 'image')).toBe('![«image»](path/to/image.png)')
	})

	it('code blocks stand on lines of their own', () => {
		expect(run('a|', 'codeBlock', 'python')).toBe('a\n```python\n«code»\n```')
		expect(run('«x = 1»', 'codeBlock', '')).toBe('«```\nx = 1\n```»')
	})

	it('diagrams select their typical line', () => {
		expect(run('|', 'diagram', 'flowchart')).toBe('```mermaid\nflowchart TD\n    «A[Start] --> B[Next step]»\n```')
		expect(run('text|', 'diagram', 'state')).toContain('text\n```mermaid\nstateDiagram-v2')
	})

	it('a rule gets blank lines around it', () => {
		expect(run('a|b', 'rule')).toBe('a\n\n---\n\n|b')
		expect(run('a\n|', 'rule')).toBe('a\n\n---|')
		expect(run('|', 'rule')).toBe('---|')
	})
})
