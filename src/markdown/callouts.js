// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Obsidian's callouts: a blockquote whose first line is `[!type]`, optionally followed by `+`
 * (foldable, open) or `-` (foldable, closed) and a title. The rest of the quote is the content.
 *
 * ```markdown
 * > [!warning]- Before you water
 * > Check the soil first.
 * ```
 */

/** Obsidian's callout types, each with its aliases. A type not listed looks like a note. */
const TYPES = {
	note: [],
	abstract: ['summary', 'tldr'],
	info: [],
	todo: [],
	tip: ['hint', 'important'],
	success: ['check', 'done'],
	question: ['help', 'faq'],
	warning: ['caution', 'attention'],
	failure: ['fail', 'missing'],
	danger: ['error'],
	bug: [],
	example: [],
	quote: ['cite'],
}

const CANONICAL = new Map(Object.entries(TYPES).flatMap(([type, aliases]) => [type, ...aliases].map((name) => [name, type])))

/** `[!type]`, `[!type|metadata]`, then `+` or `-`, then the title after spaces. */
const HEADER = /^\[!([^\]|\s]+)(?:\|[^\]\n]*)?\]([+-]?)(?=[ \t]|\n|$)[ \t]*/

/**
 * @typedef {object} Callout
 * @property {string} type the type as written, lower case (`faq`)
 * @property {string} kind the type it looks like (`question`; `note` for unknown types)
 * @property {'' | '+' | '-'} fold `+` foldable and open, `-` foldable and closed
 * @property {object[]} title the inline tokens of the title (empty: none given)
 * @property {object[]} body the inline tokens of the first paragraph's other lines
 * @property {object[]} rest the quote's other block tokens
 */

/**
 * The callout a blockquote token is, or null when it is a plain quote.
 *
 * Works on marked's tokens, so the title and content keep their inline Markdown and the page's
 * reference links: the header is cut from the first paragraph's leading text tokens, the title
 * runs to the paragraph's first line break.
 *
 * @param {{tokens: object[]}} quote marked's blockquote token
 * @return {Callout | null}
 */
export function calloutOf(quote) {
	const [first, ...rest] = quote.tokens ?? []
	if (first?.type !== 'paragraph' || !Array.isArray(first.tokens)) {
		return null
	}
	const inline = first.tokens
	let lead = 0
	let leading = ''
	while (lead < inline.length && inline[lead].type === 'text') {
		leading += inline[lead].text
		lead++
	}
	const match = HEADER.exec(leading)
	if (!match) {
		return null
	}
	const tokens = dropChars(inline, match[0].length)
	const cut = lineBreak(tokens)
	const title = tokens.slice(0, cut.index)
	if (cut.before !== null) {
		title.push(cut.before)
	}
	const body = tokens.slice(cut.index + 1)
	if (cut.after !== null) {
		body.unshift(cut.after)
	}
	const type = match[1].toLowerCase()
	return {
		type,
		kind: CANONICAL.get(type) ?? 'note',
		fold: /** @type {'' | '+' | '-'} */ (match[2]),
		title: isBlank(title) ? [] : title,
		body: isBlank(body) ? [] : body,
		rest,
	}
}

/**
 * The title a callout without one shows: its type as written, in title case (as Obsidian).
 *
 * @param {string} type
 */
export function defaultTitle(type) {
	return type.charAt(0).toUpperCase() + type.slice(1)
}

/**
 * The tokens without their first `count` characters (all in leading text tokens).
 *
 * @param {object[]} tokens
 * @param {number} count
 */
function dropChars(tokens, count) {
	const out = [...tokens]
	while (count > 0 && out.length > 0) {
		const text = out[0].text
		if (text.length <= count) {
			count -= text.length
			out.shift()
		} else {
			out[0] = textToken(text.slice(count))
			count = 0
		}
	}
	return out
}

/**
 * Where the first line ends: at a hard break (`br`) or the first newline of a text token, which
 * is split in two.
 *
 * @param {object[]} tokens
 * @return {{index: number, before: object | null, after: object | null}}
 */
function lineBreak(tokens) {
	for (let index = 0; index < tokens.length; index++) {
		const token = tokens[index]
		if (token.type === 'br') {
			return { index, before: null, after: null }
		}
		if (token.type === 'text' && token.text.includes('\n')) {
			const at = token.text.indexOf('\n')
			const before = token.text.slice(0, at)
			const after = token.text.slice(at + 1)
			return { index, before: before ? textToken(before) : null, after: after ? textToken(after) : null }
		}
	}
	return { index: tokens.length, before: null, after: null }
}

/** @param {string} text */
function textToken(text) {
	return { type: 'text', raw: text, text, escaped: false }
}

/** @param {object[]} tokens */
function isBlank(tokens) {
	return tokens.every((token) => token.type === 'text' && token.text.trim() === '')
}
