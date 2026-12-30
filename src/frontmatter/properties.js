// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { isAlias, isMap, isScalar, isSeq, parse, parseDocument, visit } from 'yaml'

/**
 * Obsidian's properties: the YAML of a page's frontmatter read into typed properties
 * (DESIGN.md "Properties"), and written back changing only what changed.
 */

/** The types a property can have, as Obsidian names them. */
export const TYPES = ['text', 'multitext', 'number', 'checkbox', 'date', 'datetime', 'tags', 'aliases']
/** The types shown as a list of chips. */
export const LIST_TYPES = ['multitext', 'tags', 'aliases']

const DATE = /^\d{4}-\d{2}-\d{2}$/
const DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/
const OPTIONS = { schema: 'core', uniqueKeys: true, prettyErrors: false }

/** Keys Obsidian always reads as lists, whatever the vault recorded. */
const KNOWN = {
	tags: 'tags',
	tag: 'tags',
	aliases: 'aliases',
	alias: 'aliases',
	cssclasses: 'multitext',
	cssclass: 'multitext',
}

/**
 * @typedef {object} Property
 * @property {string} key its name
 * @property {string} type one of TYPES, or 'yaml' for what only the YAML can show
 * @property {unknown} value a string, number, boolean, null or list of strings; for 'yaml'
 *   the block's YAML
 * @property {boolean} [readOnly] shown as YAML and kept as it is
 */

/**
 * @typedef {object} Parsed
 * @property {boolean} ok false when the YAML cannot be read as properties (`error` says why)
 * @property {string} [error] why not
 * @property {Property[]} properties in their order
 * @property {{key: string, name: string, start: number, content: number, end: number}[]} blocks
 *   per key: its name as written, where its block starts, where its value's line ends, where
 *   the block ends (offsets in the YAML)
 * @property {string} eol the YAML's line end
 * @property {string} indent the indentation of the property lines (usually none)
 */

/**
 * Reads the frontmatter's YAML into properties.
 *
 * @param {string} yaml the YAML between the fences (splitFrontmatter().yaml)
 * @param {Record<string, string>} [types] the types the vault recorded (.obsidian/types.json)
 * @return {Parsed}
 */
export function parseProperties(yaml, types = {}) {
	const eol = yaml.includes('\r\n') ? '\r\n' : '\n'
	const fail = (error) => ({ ok: false, error, properties: [], blocks: [], eol, indent: '' })
	let doc
	try {
		doc = parseDocument(yaml, OPTIONS)
	} catch (e) {
		return fail(e.message)
	}
	if (doc.errors.length) {
		return fail(doc.errors[0].message)
	}
	if (doc.contents === null) {
		return { ok: true, properties: [], blocks: [], eol, indent: '' }
	}
	if (!isMap(doc.contents) || doc.contents.flow) {
		return fail('The frontmatter is not a list of properties (key: value lines).')
	}
	const items = doc.contents.items
	if (items.some((pair) => !isScalar(pair.key) || typeof pair.key.value !== 'string' || !pair.key.range)) {
		return fail('A property name is not text.')
	}
	const starts = items.map((pair) => lineStart(yaml, pair.key.range[0]))
	// Written back at the indentation they have: every key at the same one, at a line's start.
	const indent = yaml.slice(starts[0], items[0].key.range[0])
	if (!/^[ \t]*$/.test(indent) || items.some((pair, i) => yaml.slice(starts[i], pair.key.range[0]) !== indent)) {
		return fail('The frontmatter is not a list of properties (key: value lines).')
	}
	const blocks = items.map((pair, i) => {
		const end = i + 1 < items.length ? starts[i + 1] : yaml.length
		const valueEnd = Math.max(pair.value?.range?.[1] ?? pair.key.range[1], pair.key.range[1])
		const newline = yaml.indexOf('\n', valueEnd - 1)
		return {
			key: pair.key.value,
			// The key as written (quotes and all): a changed value keeps it.
			name: yaml.slice(pair.key.range[0], pair.key.range[1]),
			start: starts[i],
			content: Math.min(newline < 0 ? end : newline + 1, end),
			end,
		}
	})
	const properties = items.map((pair, i) => {
		const property = readProperty(pair.key.value, pair.value, types)
		if (property.readOnly) {
			property.value = yaml.slice(blocks[i].start, blocks[i].end).replace(/\s+$/, '')
		}
		return property
	})
	return { ok: true, properties, blocks, eol, indent }
}

/**
 * @param {string} key
 * @param {unknown} node the value's node
 * @param {Record<string, string>} types
 * @return {Property}
 */
function readProperty(key, node, types) {
	const complex = { key, type: 'yaml', value: '', readOnly: true }
	if (node && (isAlias(node) || hasAnchorOrTag(node))) {
		return complex
	}
	let value
	if (node === null || node === undefined) {
		value = null
	} else if (isScalar(node)) {
		value = node.value
	} else if (isSeq(node) && node.items.every((item) => isScalar(item) && item.value !== null && typeof item.value !== 'object')) {
		value = node.items.map((item) => String(item.value))
	} else {
		return complex
	}
	const known = Object.hasOwn(KNOWN, key.toLowerCase()) ? KNOWN[key.toLowerCase()] : undefined
	if (known) {
		const list = asList(value, known === 'tags')
		return list ? { key, type: known, value: list } : complex
	}
	const own = (name) => (Object.hasOwn(types, name) ? types[name] : undefined)
	const recorded = own(key) ?? own(key.toLowerCase())
	if (recorded && TYPES.includes(recorded)) {
		const typed = asType(value, recorded)
		return typed === undefined ? complex : { key, type: recorded, value: typed }
	}
	return { key, type: shapeOf(value), value: value === null ? defaultValue(shapeOf(value)) : value }
}

function hasAnchorOrTag(node) {
	let found = false
	visit(node, (_, n) => {
		if (isAlias(n) || n?.anchor || (n?.tag && !n.tag.startsWith('tag:yaml.org,2002:'))) {
			found = true
			return visit.BREAK
		}
	})
	return found || !!node.anchor
}

/**
 * A list property's value: a list as it is, a text cut at commas (and at spaces for tags, as
 * Obsidian reads `tags: a b`), nothing an empty list.
 */
function asList(value, tags) {
	if (value === null) {
		return []
	}
	if (Array.isArray(value)) {
		return value
	}
	if (typeof value === 'object') {
		return null
	}
	return String(value).split(tags ? /[,\s]+/ : /,/).map((part) => part.trim()).filter(Boolean)
}

/** The value as the recorded type, or undefined when it does not match it. */
function asType(value, type) {
	if (LIST_TYPES.includes(type)) {
		return value === null ? [] : Array.isArray(value) ? value : undefined
	}
	if (value === null) {
		return defaultValue(type)
	}
	switch (type) {
		case 'number':
			return typeof value === 'number' ? value : undefined
		case 'checkbox':
			return typeof value === 'boolean' ? value : undefined
		case 'date':
			return typeof value === 'string' && DATE.test(value) ? value : undefined
		case 'datetime':
			return typeof value === 'string' && DATETIME.test(value) ? value : undefined
		default:
			return typeof value === 'string' ? value : undefined
	}
}

/** A value's type when the vault recorded none. */
export function shapeOf(value) {
	if (Array.isArray(value)) {
		return 'multitext'
	}
	if (typeof value === 'boolean') {
		return 'checkbox'
	}
	if (typeof value === 'number') {
		return 'number'
	}
	if (typeof value === 'string' && DATE.test(value)) {
		return 'date'
	}
	if (typeof value === 'string' && DATETIME.test(value)) {
		return 'datetime'
	}
	return 'text'
}

/** An empty value of a type: what a new property starts with. */
export function defaultValue(type) {
	if (LIST_TYPES.includes(type)) {
		return []
	}
	if (type === 'checkbox') {
		return false
	}
	return type === 'number' ? null : ''
}

/** A value converted for another type, as far as it goes (else the type's empty value). */
export function convertValue(value, type) {
	if (LIST_TYPES.includes(type)) {
		if (Array.isArray(value)) {
			return value
		}
		return value === null || value === '' || value === false ? [] : [String(value)]
	}
	const text = Array.isArray(value) ? value.join(', ') : value === null ? '' : String(value)
	switch (type) {
		case 'number':
			return text.trim() !== '' && Number.isFinite(Number(text)) ? Number(text) : null
		case 'checkbox':
			return value === true || text === 'true'
		case 'date':
			return DATE.test(text) ? text : DATETIME.test(text) ? text.slice(0, 10) : ''
		case 'datetime':
			return DATETIME.test(text) ? text : DATE.test(text) ? `${text}T00:00` : ''
		default:
			return text
	}
}

/**
 * The property types of a page as the API gives them (`propertyTypes`: the vault's
 * .obsidian/types.json; an empty list from PHP when there are none).
 *
 * @param {{propertyTypes?: unknown}|null} page
 * @return {Record<string, string>}
 */
export function propertyTypes(page) {
	const types = page?.propertyTypes
	return types && typeof types === 'object' && !Array.isArray(types) ? types : {}
}

function lineStart(text, offset) {
	return text.lastIndexOf('\n', offset - 1) + 1
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Writes the properties back into the YAML they were read from, changing only what changed:
 * an unchanged property keeps its bytes, a changed one gets its new form in place (the comment
 * lines after it stay), a removed one goes, a new one is appended.
 *
 * @param {string} yaml the YAML the properties were read from
 * @param {Parsed} parsed parseProperties(yaml)
 * @param {Property[]} properties the properties now
 * @return {string} the new YAML (the same string when nothing changed)
 */
export function writeProperties(yaml, parsed, properties) {
	const { blocks, eol, indent } = parsed
	const before = new Map(parsed.properties.map((p) => [p.key, p]))
	const now = new Map(properties.map((p) => [p.key, p]))
	let out = yaml.slice(0, blocks.length ? blocks[0].start : yaml.length)
	blocks.forEach((block, i) => {
		const property = now.get(block.key)
		if (!property) {
			return
		}
		const old = parsed.properties[i]
		if (property.readOnly || (property.type === old.type && same(property.value, old.value))) {
			out += yaml.slice(block.start, block.end)
			return
		}
		const rest = yaml.slice(block.content, block.end)
		let text = indent + block.name + serializeValue(property, eol, indent)
		// The last block may end without a line end (the closing fence follows on the next line
		// only if there is one): keep it so.
		if (block.content === yaml.length && !yaml.endsWith('\n')) {
			text = text.slice(0, -eol.length)
		}
		out += text + rest
	})
	const added = properties.filter((p) => !before.has(p.key))
	if (added.length) {
		if (out !== '' && !out.endsWith('\n')) {
			out += eol
		}
		out += added.map((p) => serialize(p, eol, indent)).join('')
	}
	return out
}

/**
 * One property as Obsidian writes it, with its line end.
 *
 * @param {Property} property
 * @param {string} [eol]
 * @param {string} [indent] the indentation of the property lines
 */
export function serialize(property, eol = '\n', indent = '') {
	const name = plainKey(property.key) ? property.key : JSON.stringify(property.key)
	return indent + name + serializeValue(property, eol, indent)
}

/**
 * What follows a property's name: `: value` and the line end, or a block list.
 *
 * @param {Property} property
 * @param {string} eol
 * @param {string} indent
 */
function serializeValue({ type, value }, eol, indent) {
	if (LIST_TYPES.includes(type) || Array.isArray(value)) {
		const items = Array.isArray(value) ? value : []
		if (!items.length) {
			return `: []${eol}`
		}
		return `:${eol}${items.map((item) => `${indent}  - ${scalar(String(item), (s) => `- ${s}`)}${eol}`).join('')}`
	}
	if (value === null || value === '' || value === undefined) {
		return `:${eol}`
	}
	if (typeof value === 'number' || typeof value === 'boolean') {
		return `: ${value}${eol}`
	}
	return `: ${scalar(String(value), (s) => `k: ${s}`)}${eol}`
}

/**
 * A string plain when YAML reads it back as the same string, else in double quotes (JSON's
 * escapes are YAML's).
 *
 * @param {string} text
 * @param {(s: string) => string} wrap the line it is read back in
 */
function scalar(text, wrap) {
	if (text !== '' && text.trim() === text && !/[\r\n\t]/.test(text)) {
		try {
			const back = parse(wrap(text), OPTIONS)
			if (Array.isArray(back) ? back[0] === text && back.length === 1 : back?.k === text) {
				return text
			}
		} catch {
			// quoted below
		}
	}
	return JSON.stringify(text)
}

function plainKey(key) {
	if (key === '' || key.trim() !== key || /[\r\n\t]/.test(key)) {
		return false
	}
	try {
		// The key's node, not the parsed object: an object's keys are strings even for `123:`.
		const doc = parseDocument(`${key}: x`, OPTIONS)
		const pair = isMap(doc.contents) && doc.contents.items.length === 1 ? doc.contents.items[0] : null
		return !doc.errors.length && isScalar(pair?.key) && pair.key.value === key && isScalar(pair.value) && pair.value.value === 'x'
	} catch {
		return false
	}
}

/**
 * The whole page with its properties changed: the frontmatter written back (or added, when the
 * page had none and properties were added) and the body. The page itself when nothing changed.
 *
 * @param {{open: string, yaml: string, close: string, body: string}|null} split the page as
 *   read (splitFrontmatter)
 * @param {Parsed|null} parsed its properties as read
 * @param {Property[]} properties the properties now
 * @param {string} body the body now
 */
export function composePage(split, parsed, properties, body) {
	if (split) {
		// A closing fence at the file's end without a line end gets one when a body follows.
		const close = body !== '' && !split.close.endsWith('\n') ? split.close + (split.open.endsWith('\r\n') ? '\r\n' : '\n') : split.close
		const yaml = parsed?.ok ? writeProperties(split.yaml, parsed, properties) : split.yaml
		return split.open + yaml + close + body
	}
	if (!properties.length) {
		return body
	}
	const eol = body.includes('\r\n') ? '\r\n' : '\n'
	return `---${eol}${properties.map((p) => serialize(p, eol)).join('')}---${eol}${body}`
}
