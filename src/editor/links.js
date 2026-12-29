// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { basename, linkDestination, pageTitle, relative } from '../paths.js'

/**
 * Link autocomplete: after `](` (a link or an image), the wiki's pages as relative links
 * from the page being edited; after `](page.md#` (or `](#`) that page's headings.
 */

/**
 * What is being typed: the destination of a link up to the cursor, or null outside one.
 *
 * @param {string} line the line up to the cursor
 * @return {{typed: string, page: string, hash: string|null}|null} `page` and `hash`: the
 *   typed destination cut at its `#` (`hash` null without one)
 */
export function linkContext(line) {
	const match = /\]\(([^()\s]*)$/.exec(line)
	if (!match) {
		return null
	}
	const typed = match[1]
	const cut = typed.indexOf('#')
	return cut < 0
		? { typed, page: typed, hash: null }
		: { typed, page: typed.slice(0, cut), hash: typed.slice(cut + 1) }
}

/**
 * The completions of pages: every page but the edited one, as a relative destination.
 *
 * @param {string[]} pages every page's wiki path
 * @param {string} from the edited page
 * @return {{label: string, detail: string, apply: string}[]}
 */
export function pageOptions(pages, from) {
	return pages
		.filter((path) => path !== from)
		.map((path) => {
			const destination = linkDestination(relative(from, path))
			return { label: destination, detail: pageTitle(basename(path)), apply: destination }
		})
}

/**
 * The completions of a page's headings.
 *
 * @param {{text: string, id: string}[]} headings
 * @return {{label: string, detail: string, apply: string}[]}
 */
export function headingOptions(headings) {
	return headings.map((heading) => ({ label: heading.id, detail: heading.text, apply: heading.id }))
}

/**
 * The CodeMirror completion source.
 *
 * @param {object} options
 * @param {() => string} options.path the edited page's wiki path
 * @param {() => Promise<string[]>} options.pages every page
 * @param {(destination: string) => Promise<{text: string, id: string}[]>} options.headings
 *   the headings of a typed page destination ('' for the edited page)
 * @return {import('@codemirror/autocomplete').CompletionSource}
 */
export function linkCompletions({ path, pages, headings }) {
	return async (context) => {
		const line = context.state.doc.lineAt(context.pos)
		const link = linkContext(line.text.slice(0, context.pos - line.from))
		if (!link) {
			return null
		}
		if (link.hash === null) {
			const options = pageOptions(await pages(), path())
			return { from: context.pos - link.typed.length, options, validFor: /^[^()\s#]*$/ }
		}
		const options = headingOptions(await headings(link.page))
		return { from: context.pos - link.hash.length, options, validFor: /^[^()\s#]*$/ }
	}
}
