// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Cuts a page into its frontmatter and its body, byte for byte: `open + yaml + close + body`
 * is always the page again. A page has frontmatter when its first line is `---` and a later
 * line is `---` or `...` (as Obsidian reads it).
 *
 * @param {string} text the page
 * @return {{open: string, yaml: string, close: string, body: string}|null} null without
 */
export function splitFrontmatter(text) {
	const open = /^---[ \t]*\r?\n/.exec(text)
	if (!open) {
		return null
	}
	const start = open[0].length
	const fence = /^(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/gm
	fence.lastIndex = start
	const close = fence.exec(text)
	if (!close) {
		return null
	}
	return {
		open: open[0],
		yaml: text.slice(start, close.index),
		close: close[0],
		body: text.slice(close.index + close[0].length),
	}
}

/**
 * The page's body: all of it without frontmatter.
 *
 * @param {string} text
 */
export function bodyOf(text) {
	return splitFrontmatter(text)?.body ?? text
}
