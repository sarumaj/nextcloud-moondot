// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { composePage, convertValue, parseProperties, serialize, writeProperties } from '../../src/frontmatter/properties.js'
import { splitFrontmatter } from '../../src/frontmatter/split.js'

// The corpus: frontmatter as Obsidian writes it and as people write it by hand.
const dir = join(__dirname, 'fixtures', 'frontmatter')
const fixture = (name) => readFileSync(join(dir, name), 'utf8')
function read(text, types) {
	const split = splitFrontmatter(text)
	return { split, parsed: parseProperties(split.yaml, types) }
}
const copy = (properties) => properties.map((p) => ({ ...p, value: Array.isArray(p.value) ? [...p.value] : p.value }))

describe('round trip', () => {
	for (const name of readdirSync(dir)) {
		it(`${name}: nothing changed, the same bytes`, () => {
			const text = fixture(name)
			const { split, parsed } = read(text)
			expect(composePage(split, parsed, copy(parsed.properties), split.body)).toBe(text)
		})
	}
})

describe('reading', () => {
	it('types Obsidian\'s properties by key, then by shape', () => {
		const { parsed } = read(fixture('obsidian.md'))
		expect(parsed.ok).toBe(true)
		expect(Object.fromEntries(parsed.properties.map((p) => [p.key, [p.type, p.value]]))).toEqual({
			title: ['text', 'Garden plan'],
			tags: ['tags', ['garden', 'plans/2027']],
			aliases: ['aliases', ['Beds']],
			cssclasses: ['multitext', ['wide']],
			rating: ['number', 4.5],
			done: ['checkbox', false],
			due: ['date', '2027-04-01'],
			meeting: ['datetime', '2027-04-01T10:30'],
			link: ['text', '[[Seeds]]'],
			empty: ['text', ''],
		})
	})

	it('shows what Obsidian cannot as read-only YAML', () => {
		const { parsed } = read(fixture('hand.md'))
		const byKey = Object.fromEntries(parsed.properties.map((p) => [p.key, p]))
		expect(byKey.nested).toMatchObject({ type: 'yaml', readOnly: true, value: 'nested:\n  a: 1\n  b: [x, y]' })
		expect(byKey.anchored.readOnly).toBe(true)
		expect(byKey.again.readOnly).toBe(true)
		expect(byKey.tags).toMatchObject({ type: 'tags', value: ['garden', 'plans'] })
		expect(byKey.tag).toMatchObject({ type: 'tags', value: ['one', 'two'] })
		expect(byKey.multi).toMatchObject({ type: 'text', value: 'line one\nline two\n' })
		expect(byKey.number).toMatchObject({ type: 'number', value: 31 })
	})

	it('follows the types the vault recorded, read-only when the value does not match', () => {
		const { parsed } = read('---\ncount: "3"\nwhen: 2027-01-02\nlist:\n---\n', { count: 'number', when: 'text', list: 'multitext' })
		expect(parsed.properties.map((p) => [p.key, p.type, p.value])).toEqual([
			['count', 'yaml', 'count: "3"'],
			['when', 'text', '2027-01-02'],
			['list', 'multitext', []],
		])
	})

	it('reports YAML that does not parse, and a frontmatter that is not a map', () => {
		expect(read(fixture('broken.md')).parsed).toMatchObject({ ok: false })
		expect(read('---\n- a\n---\n').parsed).toMatchObject({ ok: false })
		expect(read('---\n{a: 1}\n---\n').parsed).toMatchObject({ ok: false })
		expect(read('---\na: 1\na: 2\n---\n').parsed).toMatchObject({ ok: false })
	})
})

describe('writing', () => {
	/** Changes one property of a fixture; returns the new page. */
	function change(text, key, value) {
		const { split, parsed } = read(text)
		const properties = copy(parsed.properties).map((p) => (p.key === key ? { ...p, value } : p))
		return composePage(split, parsed, properties, split.body)
	}

	it('replaces only the changed block', () => {
		const text = fixture('obsidian.md')
		expect(change(text, 'rating', 5)).toBe(text.replace('rating: 4.5', 'rating: 5'))
		expect(change(text, 'tags', ['garden'])).toBe(text.replace('  - plans/2027\n', ''))
		expect(change(text, 'tags', [])).toBe(text.replace('tags:\n  - garden\n  - plans/2027\n', 'tags: []\n'))
		expect(change(text, 'empty', 'now')).toBe(text.replace('empty:\n', 'empty: now\n'))
	})

	it('keeps the comment lines after a changed block, and the other blocks as written', () => {
		const text = fixture('hand.md')
		const result = change(text, 'multi', 'one')
		expect(result).toBe(text.replace('multi: |\n  line one\n  line two\n', 'multi: one\n'))
		expect(result).toContain('\n# a comment between\n')
		expect(change(text, 'title', 'New')).toBe(text.replace('title: \'Quoted title\'   # a comment after\n', 'title: New\n'))
	})

	it('removes a property\'s block and appends a new one', () => {
		const text = fixture('obsidian.md')
		const { split, parsed } = read(text)
		const properties = copy(parsed.properties).filter((p) => p.key !== 'done')
		properties.push({ key: 'status', type: 'text', value: 'draft' })
		expect(composePage(split, parsed, properties, split.body))
			.toBe(text.replace('done: false\n', '').replace('empty:\n', 'empty:\nstatus: draft\n'))
	})

	it('keeps CRLF line ends', () => {
		const text = fixture('crlf.md')
		expect(change(text, 'title', 'Linux')).toBe(text.replace('Windows', 'Linux'))
		const { split, parsed } = read(text)
		expect(composePage(split, parsed, [...copy(parsed.properties), { key: 'n', type: 'number', value: 1 }], split.body))
			.toBe(text.replace('  - crlf\r\n', '  - crlf\r\nn: 1\r\n'))
	})

	it('adds a frontmatter to a page without one, and writes into an empty one', () => {
		expect(composePage(null, null, [], 'Body\n')).toBe('Body\n')
		expect(composePage(null, null, [{ key: 'tags', type: 'tags', value: ['a'] }], 'Body\n')).toBe('---\ntags:\n  - a\n---\nBody\n')
		const { split, parsed } = read(fixture('empty.md'))
		expect(composePage(split, parsed, [{ key: 'a', type: 'checkbox', value: true }], split.body)).toBe('---\na: true\n---\nOnly a body.\n')
	})

	it('keeps YAML it cannot read as it is', () => {
		const text = fixture('broken.md')
		const { split, parsed } = read(text)
		expect(composePage(split, parsed, [], 'New body\n')).toBe(text.replace('Body\n', 'New body\n'))
	})

	it('quotes only what would read back differently', () => {
		const line = (value, type = 'text') => serialize({ key: 'k', type, value })
		expect(line('plain text')).toBe('k: plain text\n')
		expect(line('[[Link]]')).toBe('k: "[[Link]]"\n')
		expect(line('12')).toBe('k: "12"\n')
		expect(line('true')).toBe('k: "true"\n')
		expect(line('yes: no')).toBe('k: "yes: no"\n')
		expect(line('a #b')).toBe('k: "a #b"\n')
		expect(line(' padded')).toBe('k: " padded"\n')
		expect(line('two\nlines')).toBe('k: "two\\nlines"\n')
		expect(line('2027-04-01', 'date')).toBe('k: 2027-04-01\n')
		expect(line('2027-04-01T10:30', 'datetime')).toBe('k: 2027-04-01T10:30\n')
		expect(line('')).toBe('k:\n')
		expect(line(['#x', '1', 'ok'], 'tags')).toBe('k:\n  - "#x"\n  - "1"\n  - ok\n')
		expect(serialize({ key: 'a: b', type: 'text', value: 'x' })).toBe('"a: b": x\n')
	})

	it('every value written reads back as the same value', () => {
		const values = ['x', '[[a|b]]', '"quoted"', "it's", 'null', '~', '0x1F', '- dash', '? q', '%x', '@x', '`x`', '{a}', 'a, b', 'ü ✓', '\\']
		for (const value of values) {
			const yaml = serialize({ key: 'k', type: 'text', value })
			expect(parseProperties(yaml).properties[0].value).toBe(value)
			const list = serialize({ key: 'k', type: 'multitext', value: [value] })
			expect(parseProperties(list).properties[0].value).toEqual([value])
		}
	})

	it('keeps the indentation and the written key of a changed property', () => {
		const yaml = '  a: x\n  \'b c\': y\n'
		const parsed = parseProperties(yaml)
		expect(parsed.ok).toBe(true)
		const changed = writeProperties(yaml, parsed, [{ key: 'a', type: 'text', value: 'new' }, { key: 'b c', type: 'tags', value: ['t'] }, { key: 'd', type: 'number', value: 1 }])
		expect(changed).toBe('  a: new\n  \'b c\':\n    - t\n  d: 1\n')
		expect(parseProperties(changed).properties.map((p) => p.value)).toEqual(['new', ['t'], 1])
		// A comment at another indentation is not a key.
		expect(parseProperties('a: 1\n  # x\nb: 2\n').ok).toBe(true)
	})

	it('quotes names YAML would read as something else', () => {
		for (const key of ['123', 'true', 'null', '~', 'a: b', '- x', '#x']) {
			const yaml = serialize({ key, type: 'text', value: 'v' })
			expect(parseProperties(yaml).properties.map((p) => [p.key, p.value])).toEqual([[key, 'v']])
		}
	})

	it('takes names like constructor and __proto__ as any other', () => {
		const { properties } = parseProperties('constructor: a\n__proto__: b\n', { constructor: 'x' })
		expect(properties.map((p) => [p.key, p.type])).toEqual([['constructor', 'text'], ['__proto__', 'text']])
	})

	it('puts a line end after a closing fence at the file\'s end when a body follows', () => {
		const { split, parsed } = read('---\ntitle: x\n---')
		expect(composePage(split, parsed, copy(parsed.properties), '')).toBe('---\ntitle: x\n---')
		expect(composePage(split, parsed, copy(parsed.properties), 'Body')).toBe('---\ntitle: x\n---\nBody')
	})

	it('leaves the YAML untouched when nothing changed', () => {
		const yaml = 'a: 1 # one\n'
		const parsed = parseProperties(yaml)
		expect(writeProperties(yaml, parsed, copy(parsed.properties))).toBe(yaml)
	})
})

describe('converting a value to another type', () => {
	it('keeps what fits', () => {
		expect(convertValue('3', 'number')).toBe(3)
		expect(convertValue('x', 'number')).toBe(null)
		expect(convertValue('a', 'tags')).toEqual(['a'])
		expect(convertValue(['a', 'b'], 'text')).toBe('a, b')
		expect(convertValue('2027-01-02', 'datetime')).toBe('2027-01-02T00:00')
		expect(convertValue('2027-01-02T10:00', 'date')).toBe('2027-01-02')
		expect(convertValue('true', 'checkbox')).toBe(true)
	})
})
