// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { escapeAttribute, escapeHtml } from './escape.js'

/**
 * Obsidian's math: `$…$` inline, `$$…$$` displayed (on lines of their own or inside a
 * paragraph). As in Obsidian (and Pandoc), an inline formula's opening `$` is followed by a
 * character that is not a space, its closing `$` follows one and is not followed by a digit:
 * "$5 and $6" stays text. `\$` is a dollar sign; a formula never spans a blank line.
 *
 * Formulas become placeholders that show their source (`.moondot-math[data-tex]`,
 * URI-encoded as Mermaid's: DOMPurify drops attributes holding `-->` or `]>`); KaTeX draws
 * them after DOMPurify (markdown/enhance.js), as its output needs style attributes, which the
 * sanitiser removes.
 */

/** A blank line, which ends a formula as it ends a paragraph. */
const BLANK_LINE = /\n[ \t]*\n/
const BLOCK = /^ {0,3}\$\$([\s\S]+?)\$\$[ \t]*(?:\n+|$)/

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
 * The inline formula at the start of `src` (which starts with `$`), or null.
 *
 * @param {string} src
 * @return {{raw: string, tex: string, display: boolean}|null}
 */
export function inlineMath(src) {
	if (src.startsWith('$$')) {
		const end = src.indexOf('$$', 2)
		const tex = end < 0 ? '' : src.slice(2, end)
		if (tex.trim() === '' || BLANK_LINE.test(tex)) {
			return null
		}
		return { raw: src.slice(0, end + 2), tex: tex.trim(), display: true }
	}
	if (src.length < 3 || /\s/.test(src[1])) {
		return null
	}
	for (let i = 1; i < src.length; i++) {
		const c = src[i]
		if (c === '\\') {
			i++
		} else if (c === '\n' && /^\n[ \t]*\n/.test(src.slice(i))) {
			return null
		} else if (c === '$' && i > 1 && !/\s/.test(src[i - 1]) && !/\d/.test(src[i + 1] ?? '')) {
			return { raw: src.slice(0, i + 1), tex: src.slice(1, i), display: false }
		}
	}
	return null
}

/** @return {import('marked').MarkedExtension} */
export function math() {
	return {
		extensions: [{
			name: 'mathBlock',
			level: 'block',
			tokenizer(src) {
				const match = BLOCK.exec(src)
				if (!match || match[1].trim() === '' || BLANK_LINE.test(match[1])) {
					return undefined
				}
				return { type: 'mathBlock', raw: match[0], tex: match[1].trim() }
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
