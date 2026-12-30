// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { escapeAttribute, escapeHtml } from './escape.js'

/**
 * Obsidian's math: `$…$` inline, `$$…$$` displayed (on lines of their own or inside a
 * paragraph). As in Obsidian (and Pandoc), an inline formula's opening `$` is followed by a
 * character that is not a space, its closing `$` follows one and is not followed by a digit:
 * "$5 and $6" stays text. `\$` is a dollar sign; a formula never spans a blank line or holds
 * a backtick (a code span wins).
 *
 * Formulas become placeholders that show their source (`.moondot-math[data-tex]`,
 * URI-encoded as Mermaid's: DOMPurify drops attributes holding `-->` or `]>`); KaTeX draws
 * them after DOMPurify (markdown/enhance.js), as its output needs style attributes, which the
 * sanitiser removes.
 */

/** A blank line at the index the regex's lastIndex is set to. */
const BLANK_LINE_AT = /\n[ \t]*\n/y
/** The start of a block formula: `$$` at the start of a line, indented by up to three spaces. */
const BLOCK_OPEN = /^ {0,3}\$\$/
const BLOCK_START = /(?:^|\n) {0,3}\$\$/
const BLOCK_CLOSE = /^\$\$[ \t]*(?:\n+|$)/

/** @param {string} src @param {number} at */
function blankLineAt(src, at) {
	BLANK_LINE_AT.lastIndex = at
	return BLANK_LINE_AT.test(src)
}

/**
 * The index of the first `$$` from `from` on that no backslash escapes, or -1 when there is
 * none before a blank line.
 *
 * @param {string} src
 * @param {number} from
 */
function closingDollars(src, from) {
	for (let i = from; i < src.length - 1; i++) {
		if (src[i] === '\\') {
			i++
		} else if (src[i] === '\n' && blankLineAt(src, i)) {
			return -1
		} else if (src[i] === '$' && src[i + 1] === '$') {
			return i
		}
	}
	return -1
}

/**
 * The placeholder of a formula.
 *
 * @param {string} tex the TeX source, without its dollars
 * @param {boolean} display shown on a line of its own
 * @param {'div'|'span'} tag
 */
function placeholder(tex, display, tag) {
	const dollars = display ? '$$' : '$'
	const cls = display ? 'moondot-math moondot-math--display' : 'moondot-math'
	return `<${tag} class="${cls}" data-tex="${escapeAttribute(encodeURIComponent(tex))}">${escapeHtml(dollars + tex + dollars)}</${tag}>`
}

/**
 * The inline formula at the start of `src` (which starts with `$`), or null. A `$` that cannot
 * close the formula ends the attempt, as does a backtick (a code span wins) or a blank line:
 * in "$5 and $6, let $x$ be" only `$x$` is a formula.
 *
 * @param {string} src
 * @return {{raw: string, tex: string, display: boolean}|null}
 */
export function inlineMath(src) {
	if (src.startsWith('$$')) {
		const end = closingDollars(src, 2)
		const tex = end < 0 ? '' : src.slice(2, end)
		return tex.trim() === '' ? null : { raw: src.slice(0, end + 2), tex: tex.trim(), display: true }
	}
	if (src.length < 3 || /\s/.test(src[1])) {
		return null
	}
	for (let i = 1; i < src.length; i++) {
		const c = src[i]
		if (c === '\\') {
			i++
		} else if (c === '`' || (c === '\n' && blankLineAt(src, i))) {
			return null
		} else if (c === '$') {
			const closes = !/\s/.test(src[i - 1]) && !/\d/.test(src[i + 1] ?? '')
			return closes ? { raw: src.slice(0, i + 1), tex: src.slice(1, i), display: false } : null
		}
	}
	return null
}

/**
 * The block formula at the start of `src`: `$$` opening a line and `$$` ending one, or null.
 *
 * @param {string} src
 * @return {{raw: string, tex: string}|null}
 */
export function blockMath(src) {
	const open = BLOCK_OPEN.exec(src)
	const end = open ? closingDollars(src, open[0].length) : -1
	const close = end < 0 ? null : BLOCK_CLOSE.exec(src.slice(end))
	const tex = close ? src.slice(open[0].length, end).trim() : ''
	return tex === '' ? null : { raw: src.slice(0, end + close[0].length), tex }
}

/**
 * The text with each formula's inside replaced by letters of the same length, for marked's
 * search of emphasis delimiters: a `*` in `$a*b$` does not close the emphasis around it.
 *
 * @param {string} src marked's masked source (escaped characters already masked)
 */
export function maskMath(src) {
	if (!src.includes('$')) {
		return src
	}
	let out = ''
	let from = 0
	for (let i = src.indexOf('$'); i >= 0; i = src.indexOf('$', i)) {
		const found = src[i - 1] === '\\' ? null : inlineMath(src.slice(i))
		if (found === null) {
			i += src.startsWith('$$', i) ? 2 : 1
			continue
		}
		const dollars = found.display ? 2 : 1
		const end = i + found.raw.length
		out += src.slice(from, i + dollars) + 'a'.repeat(found.raw.length - 2 * dollars) + src.slice(end - dollars, end)
		i = end
		from = end
	}
	return out + src.slice(from)
}

/** @return {import('marked').MarkedExtension} */
export function math() {
	return {
		hooks: { emStrongMask: maskMath },
		extensions: [{
			name: 'mathBlock',
			level: 'block',
			start(src) {
				const match = BLOCK_START.exec(src)
				return match ? match.index + (match[0].startsWith('\n') ? 1 : 0) : undefined
			},
			tokenizer(src) {
				const found = blockMath(src)
				return found === null ? undefined : { type: 'mathBlock', ...found }
			},
			renderer({ tex }) {
				return placeholder(tex, true, 'div') + '\n'
			},
		}, {
			name: 'math',
			level: 'inline',
			start(src) {
				const at = src.indexOf('$')
				return at < 0 ? undefined : at
			},
			tokenizer(src) {
				const found = src.startsWith('$') ? inlineMath(src) : null
				return found === null ? undefined : { type: 'math', ...found }
			},
			renderer({ tex, display }) {
				return placeholder(tex, display, 'span')
			},
		}],
	}
}
