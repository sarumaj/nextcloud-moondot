// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The headings of a page's source with their lines, for the contents while editing: ATX
 * headings (`# Title`) outside fenced code and the frontmatter. Setext headings (a line
 * underlined with `===`) are left out.
 *
 * @param {string} text the page
 * @param {boolean} [frontmatter] whether the text may start with frontmatter (false: the body alone)
 * @return {{level: number, text: string, line: number}[]} `line` 1-based
 */
export function outline(text, frontmatter = true) {
	const lines = text.split(/\r?\n/)
	const headings = []
	let fence = null
	let i = 0
	if (frontmatter && /^---[ \t]*$/.test(lines[0] ?? '')) {
		const close = lines.findIndex((line, index) => index > 0 && /^(?:---|\.\.\.)[ \t]*$/.test(line))
		if (close > 0) {
			i = close + 1
		}
	}
	for (; i < lines.length; i++) {
		const line = lines[i]
		const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)
		if (fence) {
			if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && line.trim() === marker[1]) {
				fence = null
			}
			continue
		}
		if (marker) {
			fence = marker[1]
			continue
		}
		const match = /^ {0,3}(#{1,6})(?=[ \t]|$)/.exec(line)
		if (match) {
			// The closing hashes go, when a space comes before them (linear: no backtracking).
			const rest = line.slice(match[0].length).trim()
			const text = /^#+$/.test(rest) ? '' : rest.replace(/[ \t]#+$/, '').trim()
			headings.push({ level: match[1].length, text, line: i + 1 })
		}
	}
	return headings
}
