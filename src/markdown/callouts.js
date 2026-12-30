// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Tokenizer } from 'marked'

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

const KINDS = new Map(Object.entries(TYPES).flatMap(([type, aliases]) => [type, ...aliases].map((name) => [name, type])))

/**
 * A callout's first line: the quote marker, `[!type]` or `[!type|metadata]`, `+` or `-`, then
 * the title after spaces. Groups: the marker, the type, the fold, the title.
 */
const HEADER = /^( {0,3}>[ \t]?)\[!([^\]|\s]+)(?:\|[^\]\n]*)?\]([+-]?)(?:[ \t]+([^\n]*))?$/

/**
 * Stands for the header line while marked reads the quote: an HTML block of its own, so the
 * lines after it are read as they are (`---` a rule, not the underline of a heading).
 */
const PLACEHOLDER = '<!-- moondot-callout -->'

/**
 * The title a callout without one shows: its type as written, in title case (as Obsidian).
 *
 * @param {string} type
 */
export function defaultTitle(type) {
	return type.charAt(0).toUpperCase() + type.slice(1)
}

/** @param {string} s */
function escapeHtml(s) {
	return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/**
 * The marked extension: blockquotes starting with a callout header become `callout` tokens,
 * rendered as `.moondot-callout` boxes (`<details>` when foldable); other quotes stay quotes.
 *
 * The quote is read by marked's own blockquote tokenizer with the header line swapped for a
 * placeholder, so its extent and content follow marked's rules. The title is read as inline
 * Markdown on its own (it never runs into the next line) and, as all inline text, after the
 * whole page, so the page's reference links and footnotes work in it.
 *
 * @return {import('marked').MarkedExtension}
 */
export function callouts() {
	return {
		tokenizer: {
			blockquote(src) {
				const end = src.indexOf('\n')
				const first = end < 0 ? src : src.slice(0, end)
				const header = HEADER.exec(first)
				if (!header) {
					return false
				}
				// The title is queued before the content, so its footnotes are numbered first.
				const title = (header[4] ?? '').trim()
				const titleTokens = title === '' ? null : this.lexer.inline(title)
				const stand = header[1] + PLACEHOLDER
				const quote = Tokenizer.prototype.blockquote.call(this, stand + src.slice(first.length))
				if (!quote || quote.tokens[0]?.type !== 'html' || !quote.raw.startsWith(stand)) {
					const queue = this.lexer.inlineQueue
					const queued = queue.findIndex((entry) => entry.tokens === titleTokens)
					if (titleTokens !== null && queued >= 0) {
						queue.splice(queued, 1)
					}
					return false
				}
				const type = header[2].toLowerCase()
				return {
					type: 'callout',
					raw: first + quote.raw.slice(stand.length),
					calloutType: type,
					kind: KINDS.get(type) ?? 'note',
					fold: header[3],
					title: titleTokens,
					tokens: quote.tokens.slice(1),
				}
			},
		},
		extensions: [{
			name: 'callout',
			level: 'block',
			childTokens: ['title', 'tokens'],
			renderer(token) {
				const heading = token.title === null ? escapeHtml(defaultTitle(token.calloutType)) : this.parser.parseInline(token.title)
				const content = this.parser.parse(token.tokens)
				const attributes = `class="moondot-callout moondot-callout--${token.kind}" data-callout="${escapeHtml(token.calloutType)}"`
				// One element for the title, so its inline parts are not flex items of their own.
				const label = `<span class="moondot-callout__label">${heading}</span>`
				const inner = content.trim() === '' ? '' : `<div class="moondot-callout__content">\n${content}</div>\n`
				if (token.fold === '') {
					return `<div ${attributes}>\n<div class="moondot-callout__title">${label}</div>\n${inner}</div>\n`
				}
				const open = token.fold === '+' ? ' open' : ''
				return `<details ${attributes}${open}>\n<summary class="moondot-callout__title">${label}</summary>\n${inner}</details>\n`
			},
		}],
	}
}
