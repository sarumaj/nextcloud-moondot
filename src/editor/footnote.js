// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { styleTags, tags } from '@lezer/highlight'

/**
 * Footnotes for @lezer/markdown, whose GFM has none: references `[^label]` in the text, and
 * definitions `[^label]: text` at the start of a paragraph (their text is parsed as inline
 * Markdown). The labels are highlighted as labels, their brackets as markup.
 *
 * @type {import('@lezer/markdown').MarkdownConfig}
 */
export const Footnotes = {
	defineNodes: [
		{ name: 'FootnoteReference', style: tags.labelName },
		{ name: 'FootnoteDefinition', block: true },
		{ name: 'FootnoteLabel', style: tags.labelName },
		{ name: 'FootnoteMark', style: tags.processingInstruction },
	],
	parseInline: [{
		name: 'FootnoteReference',
		before: 'Link',
		parse(cx, next, pos) {
			// '[' then '^'
			if (next !== 91 || cx.char(pos + 1) !== 94) {
				return -1
			}
			const end = labelEnd(cx.slice(pos, cx.end))
			if (end < 0) {
				return -1
			}
			return cx.addElement(cx.elt('FootnoteReference', pos, pos + end, [
				cx.elt('FootnoteMark', pos, pos + 2),
				cx.elt('FootnoteMark', pos + end - 1, pos + end),
			]))
		},
	}],
	parseBlock: [{
		name: 'FootnoteDefinition',
		before: 'LinkReference',
		leaf(cx, leaf) {
			const end = labelEnd(leaf.content)
			if (end < 0 || leaf.content[end] !== ':') {
				return null
			}
			return {
				nextLine: () => false,
				finish(cx, leaf) {
					const start = leaf.start
					const label = cx.elt('FootnoteLabel', start, start + end + 1, [
						cx.elt('FootnoteMark', start, start + 2),
						cx.elt('FootnoteMark', start + end - 1, start + end + 1),
					])
					const text = cx.parser.parseInline(leaf.content.slice(end + 1), start + end + 1)
					cx.addLeafElement(leaf, cx.elt('FootnoteDefinition', start, start + leaf.content.length, [label, ...text]))
					return true
				},
			}
		},
	}],
}

/**
 * The length of a footnote label `[^label]` at the start of a text, or -1: the label is one
 * or more characters, no spaces or brackets.
 *
 * @param {string} text
 */
export function labelEnd(text) {
	const match = /^\[\^[^\s[\]^]+\]/.exec(text)
	return match ? match[0].length : -1
}

/**
 * Links and images in the link colour as a whole, their text too (@lezer/markdown styles only
 * their marks and URL).
 *
 * @type {import('@lezer/markdown').MarkdownConfig}
 */
export const LinkText = {
	props: [styleTags({ 'Link Image': tags.link })],
}
