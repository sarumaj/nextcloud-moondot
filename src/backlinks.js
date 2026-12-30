// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { renderMarkdown } from './markdown/render.js'
import { comparePaths } from './paths.js'

/**
 * A page the API found holding the shown page's name (`GET backlinks`), with its text.
 *
 * @typedef {object} BacklinkCandidate
 * @property {string} path the page
 * @property {string} content its Markdown
 */

/**
 * The pages that link to `path`, in tree order: the candidates whose rendering, as the view
 * renders them, has a link that opens this page (`a[data-page]`, also from a wikilink or a
 * page embed). So exactly what a reader can follow counts: not links in code or the
 * frontmatter, and a wikilink by name only when it finds this page from the linking page's
 * folder.
 *
 * @param {string} path the page shown
 * @param {BacklinkCandidate[]} candidates the API's candidates
 * @param {import('./markdown/wikilinks.js').WikiIndex} index the wiki's files
 * @return {string[]}
 */
export function backlinksTo(path, candidates, index) {
	const template = document.createElement('template')
	const linking = candidates.filter((candidate) => {
		if (candidate.path === path) {
			return false
		}
		const { html } = renderMarkdown(candidate.content, {
			path: candidate.path,
			fileUrl: () => '',
			pageUrl: () => '',
			index,
		})
		// A template's content is inert: nothing in it loads.
		template.innerHTML = html
		return [...template.content.querySelectorAll('a[data-page]')].some((a) => a.getAttribute('data-page') === path)
	})
	return linking.map((candidate) => candidate.path).sort(comparePaths)
}
