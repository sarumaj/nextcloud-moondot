// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { getCanonicalLocale } from '@nextcloud/l10n'
import { n } from '../l10n.js'

/**
 * Words and reading time of a page, counted in its rendered HTML (markdown/render.js): the text a
 * reader sees, so the frontmatter, comments, link targets and Markdown's marks are not words,
 * and wikilinks, code and lists count as the renderer shows them. Formulas are not words. Words
 * are found by word segmentation (Intl.Segmenter, in the user's locale), so languages without
 * spaces count too; numbers are words, as in Obsidian.
 */

/** Words read in a minute (a common average for reading on a screen). */
export const WORDS_PER_MINUTE = 200

let segmenter = null

/**
 * The text of rendered HTML, its text nodes apart (table cells and list items are not run
 * together). A <template> parses without loading images.
 *
 * @param {string} html
 */
export function readableText(html) {
	const template = document.createElement('template')
	template.innerHTML = html
	template.content.querySelectorAll('.moondot-math').forEach((formula) => formula.remove())
	const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT)
	const parts = []
	while (walker.nextNode()) {
		parts.push(walker.currentNode.nodeValue)
	}
	return parts.join(' ')
}

/**
 * The number of words of a rendered page.
 *
 * @param {string} html the page as markdown/render.js renders it
 */
export function countWords(html) {
	segmenter ??= new Intl.Segmenter(getCanonicalLocale(), { granularity: 'word' })
	let words = 0
	for (const segment of segmenter.segment(readableText(html))) {
		if (segment.isWordLike) {
			words++
		}
	}
	return words
}

/**
 * Minutes to read a number of words: at least one for any words, none for none.
 *
 * @param {number} words
 */
export function readingMinutes(words) {
	return words === 0 ? 0 : Math.max(1, Math.round(words / WORDS_PER_MINUTE))
}

/**
 * A page's length for people: "1,234 words" and "6 minutes to read", numbers in the user's
 * locale; null for a page without words.
 *
 * @param {number} words
 * @return {{words: string, time: string}|null}
 */
export function describeLength(words) {
	if (words === 0) {
		return null
	}
	const minutes = readingMinutes(words)
	const number = new Intl.NumberFormat(getCanonicalLocale())
	return {
		words: n('{count} word', '{count} words', words, { count: number.format(words) }),
		time: n('{count} minute to read', '{count} minutes to read', minutes, { count: number.format(minutes) }),
	}
}
