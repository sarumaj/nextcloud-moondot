// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The formatting bar's operations, as pure functions from the text and its selection to one
 * change and the selection after it. The editor applies the result as one CodeMirror
 * transaction, so that each is one undo step. Texts without a selection are the placeholders
 * of Markdown Wiki (docs/parity.md, E-3).
 *
 * @typedef {{from: number, to: number}} Range
 * @typedef {{changes: {from: number, to: number, insert: string}, selection: {anchor: number, head: number}}} Edit
 */

/** The placeholder of each inline format, when nothing is selected. */
export const PLACEHOLDERS = {
	'**': 'bold text',
	'*': 'italic text',
	'~~': 'strikethrough text',
	'`': 'code',
}

/**
 * @param {number} from
 * @param {number} to
 * @param {string} insert
 * @param {number} anchor
 * @param {number} head
 * @return {Edit}
 */
function edit(from, to, insert, anchor, head = anchor) {
	return { changes: { from, to, insert }, selection: { anchor, head } }
}

/**
 * Wraps the selection in a mark (`**`, `*`, `~~`, `` ` ``), or takes the mark away when the
 * selection already has it; without a selection inserts the placeholder, selected.
 *
 * @param {string} text
 * @param {Range} range
 * @param {string} mark
 * @param {string} placeholder
 * @return {Edit}
 */
export function toggleInline(text, { from, to }, mark, placeholder = PLACEHOLDERS[mark] ?? '') {
	const selected = text.slice(from, to)
	if (selected.length >= 2 * mark.length && selected.startsWith(mark) && selected.endsWith(mark)
		&& !(mark === '*' && selected.startsWith('**') && !selected.startsWith('***'))) {
		const inner = selected.slice(mark.length, selected.length - mark.length)
		return edit(from, to, inner, from, from + inner.length)
	}
	// The marks just outside the selection: take them away.
	if (selected && text.slice(from - mark.length, from) === mark && text.slice(to, to + mark.length) === mark
		&& !(mark === '*' && (text[from - 2] === '*' || text[to + 1] === '*'))) {
		return edit(from - mark.length, to + mark.length, selected, from - mark.length, to - mark.length)
	}
	const inner = selected || placeholder
	return edit(from, to, mark + inner + mark, from + mark.length, from + mark.length + inner.length)
}

/**
 * The whole lines a range touches.
 *
 * @param {string} text
 * @param {Range} range
 */
export function lineRange(text, { from, to }) {
	// lastIndexOf() takes -1 as 0, which would find a line break at the very start.
	const start = from === 0 ? 0 : text.lastIndexOf('\n', from - 1) + 1
	// A selection ending at the start of a line does not take that line.
	const last = to > from && text[to - 1] === '\n' ? to - 1 : to
	let end = text.indexOf('\n', last)
	if (end < 0) {
		end = text.length
	}
	return { start, end, lines: text.slice(start, end).split('\n') }
}

/**
 * Replaces each line of the range by `map(line, index, lines)` and selects the lines.
 *
 * @param {string} text
 * @param {Range} range
 * @param {(line: string, index: number, lines: string[]) => string} map
 * @return {Edit}
 */
function mapLines(text, range, map) {
	const { start, end, lines } = lineRange(text, range)
	const insert = lines.map(map).join('\n')
	if (range.from === range.to && lines.length === 1) {
		// A cursor stays where it was in the line's text.
		const delta = insert.length - lines[0].length
		return edit(start, end, insert, Math.max(start, range.from + delta))
	}
	return edit(start, end, insert, start, start + insert.length)
}

const LIST_MARK = /^\s*(?:[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+|>\s?)/
const HEADING = /^#{1,6}\s+/

/**
 * Makes the lines headings of a level (`# `, `## `, `### `), or plain text again when they
 * are headings of that level already.
 *
 * @param {string} text
 * @param {Range} range
 * @param {number} level 1 to 6
 */
export function heading(text, range, level) {
	const mark = `${'#'.repeat(level)} `
	const { lines } = lineRange(text, range)
	const all = lines.every((line) => line.startsWith(mark) && !line.startsWith(`${mark.trim()}#`))
	return mapLines(text, range, (line) => {
		const content = line.replace(HEADING, '')
		if (all) {
			return content
		}
		return content.trim() ? mark + content : mark.trimEnd()
	})
}

/**
 * Bullet list (`- `), or plain lines again when every line is one already.
 *
 * @param {string} text
 * @param {Range} range
 */
export function bulletList(text, range) {
	const { lines } = lineRange(text, range)
	const all = lines.every((line) => /^\s*[-*+]\s+(?!\[[ xX]\]\s)/.test(line))
	return mapLines(text, range, (line) => all ? line.replace(/^\s*[-*+]\s+/, '') : `- ${line.replace(LIST_MARK, '')}`)
}

/**
 * Numbered list (`1. `, `2. `, ...), or plain lines again.
 *
 * @param {string} text
 * @param {Range} range
 */
export function orderedList(text, range) {
	const { lines } = lineRange(text, range)
	const all = lines.every((line) => /^\s*\d+[.)]\s+/.test(line))
	return mapLines(text, range, (line, index) => all
		? line.replace(/^\s*\d+[.)]\s+/, '')
		: `${index + 1}. ${line.replace(LIST_MARK, '')}`)
}

/**
 * Task list (`- [ ] `); when every line is a task already, ticks or unticks each.
 *
 * @param {string} text
 * @param {Range} range
 */
export function taskList(text, range) {
	const { lines } = lineRange(text, range)
	const task = /^(\s*[-*+]\s+)\[([ xX])\](\s+)/
	const all = lines.every((line) => task.test(line))
	return mapLines(text, range, (line) => {
		if (all) {
			return line.replace(task, (_, lead, mark, space) => `${lead}[${mark === ' ' ? 'x' : ' '}]${space}`)
		}
		const match = task.exec(line)
		return match ? line : `- [ ] ${line.replace(LIST_MARK, '')}`
	})
}

/**
 * Quote (`> `), or the quote taken away when every line is quoted.
 *
 * @param {string} text
 * @param {Range} range
 */
export function quote(text, range) {
	const { lines } = lineRange(text, range)
	const all = lines.every((line) => /^\s*>/.test(line))
	return mapLines(text, range, (line) => all ? line.replace(/^\s*>\s?/, '') : `> ${line}`)
}

/**
 * A link around the selection (or "link text"), the text selected.
 *
 * @param {string} text
 * @param {Range} range
 * @param {string} label the placeholder
 */
export function link(text, { from, to }, label = 'link text') {
	const inner = text.slice(from, to) || label
	return edit(from, to, `[${inner}](https://)`, from + 1, from + 1 + inner.length)
}

/**
 * An image with the selection (or "image") as its text, the text selected.
 *
 * @param {string} text
 * @param {Range} range
 * @param {string} label the placeholder
 */
export function image(text, { from, to }, label = 'image') {
	const inner = text.slice(from, to) || label
	return edit(from, to, `![${inner}](path/to/image.png)`, from + 2, from + 2 + inner.length)
}

/**
 * Line breaks so that a block inserted at a range stands on lines of its own.
 *
 * @param {string} text
 * @param {Range} range
 * @param {boolean} blank whether a blank line separates it (a rule)
 */
function blockBreaks(text, { from, to }, blank) {
	const want = blank ? 2 : 1
	const missing = (side, newlines) => side === '' ? '' : '\n'.repeat(Math.max(0, want - newlines))
	const before = text.slice(0, from)
	const after = text.slice(to)
	return {
		lead: missing(before, /\n*$/.exec(before)[0].length),
		trail: missing(after, /^\n*/.exec(after)[0].length),
	}
}

/**
 * A fenced code block of a language ('' for none) around the selection, or with "code".
 *
 * @param {string} text
 * @param {Range} range
 * @param {string} language
 */
export function codeBlock(text, range, language = '') {
	const { from, to } = range
	const { lead, trail } = blockBreaks(text, range, false)
	const inner = text.slice(from, to) || 'code'
	const open = `${lead}\`\`\`${language}\n`
	const insert = `${open}${inner}\n\`\`\`${trail}`
	return text.slice(from, to)
		? edit(from, to, insert, from + lead.length, from + insert.length - trail.length)
		: edit(from, to, insert, from + open.length, from + open.length + inner.length)
}

/** Markdown Wiki's diagram templates: the source and the part selected after inserting. */
export const DIAGRAMS = {
	flowchart: ['flowchart TD\n    A[Start] --> B[Next step]', 'A[Start] --> B[Next step]'],
	sequence: ['sequenceDiagram\n    participant A as User\n    participant B as Service\n    A->>B: Request\n    B-->>A: Response', 'A->>B: Request'],
	class: ['classDiagram\n    class Example {\n        +String name\n        +run()\n    }', 'Example'],
	state: ['stateDiagram-v2\n    [*] --> Ready\n    Ready --> Running\n    Running --> [*]', 'Ready --> Running'],
}

/**
 * A Mermaid diagram of a template (flowchart, sequence, class, state) in place of the
 * selection, its typical line selected.
 *
 * @param {string} text
 * @param {Range} range
 * @param {keyof DIAGRAMS} type
 */
export function diagram(text, range, type) {
	const [source, part] = DIAGRAMS[type]
	const { lead, trail } = blockBreaks(text, range, false)
	const insert = `${lead}\`\`\`mermaid\n${source}\n\`\`\`${trail}`
	const at = range.from + insert.indexOf(part)
	return edit(range.from, range.to, insert, at, at + part.length)
}

/**
 * A horizontal rule (`---`) with blank lines around it, the cursor after it.
 *
 * @param {string} text
 * @param {Range} range
 */
export function rule(text, range) {
	const { lead, trail } = blockBreaks(text, range, true)
	const insert = `${lead}---${trail}`
	return edit(range.from, range.to, insert, range.from + insert.length)
}
