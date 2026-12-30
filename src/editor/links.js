// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { resolveWikilink } from '../markdown/wikilinks.js'
import { basename, isPage, linkDestination, pageTitle, parent, relative } from '../paths.js'

/**
 * Link autocomplete: after `](` (a link or an image), the wiki's pages as relative links
 * from the page being edited; after `](page.md#` (or `](#`) that page's headings. After `[[`
 * (a wikilink) the pages by name, after `![[` the images too, after `[[Page#` its headings.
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
 * The wikilink being typed up to the cursor, or null outside one.
 *
 * @param {string} line the line up to the cursor
 * @return {{embed: boolean, target: string, heading: string|null}|null}
 */
export function wikilinkContext(line) {
	const match = /(!?)\[\[([^[\]|#\n]*)(?:#([^[\]|#\n]*))?$/.exec(line)
	return match ? { embed: match[1] === '!', target: match[2], heading: match[3] ?? null } : null
}

/**
 * The completions of wikilink targets: each file by the shortest text that finds it again
 * (resolveWikilink()): its name (a page without `.md`), else with its folders, else as a
 * relative path (`../Plan`) when a file of that name is nearer to the edited page.
 *
 * @param {string[]} files wiki paths
 * @param {string} from the edited page
 * @param {string} close what follows each (`]]`, or '' when it is there already)
 * @param {import('../markdown/wikilinks.js').WikiIndex} index every page and image
 * @return {{label: string, detail: string, apply: string}[]}
 */
export function wikilinkOptions(files, from, close, index) {
	return files
		.filter((path) => path !== from)
		.map((path) => {
			const label = wikilinkTarget(path, from, index)
			return { label, detail: parent(path), apply: label + close }
		})
}

/**
 * @param {string} path
 * @param {string} from
 * @param {import('../markdown/wikilinks.js').WikiIndex} index
 */
function wikilinkTarget(path, from, index) {
	const bare = isPage(path) ? path.replace(/\.(?:md|markdown)$/i, '') : path
	const segments = bare.split('/')
	for (let take = 1; take <= segments.length; take++) {
		const text = segments.slice(-take).join('/')
		if (resolveWikilink(text, from, index) === path) {
			return text
		}
	}
	const near = relative(from, bare)
	return near.startsWith('../') ? near : `./${near}`
}

/**
 * The CodeMirror completion source.
 *
 * @param {object} options
 * @param {() => string} options.path the edited page's wiki path
 * @param {() => Promise<string[]>} options.pages every page
 * @param {(destination: string) => Promise<{text: string, id: string}[]>} options.headings
 *   the headings of a typed page destination ('' for the edited page)
 * @param {() => Promise<import('../markdown/wikilinks.js').WikiIndex|null>} options.wikiIndex
 *   every page and image (null when they cannot be loaded)
 * @param {(target: string) => Promise<{text: string, id: string}[]>} options.wikiHeadings the
 *   headings of the page a wikilink target names ('' for the edited page)
 * @return {import('@codemirror/autocomplete').CompletionSource}
 */
export function linkCompletions({ path, pages, headings, wikiIndex, wikiHeadings }) {
	return async (context) => {
		const line = context.state.doc.lineAt(context.pos)
		const before = line.text.slice(0, context.pos - line.from)
		const wiki = wikilinkContext(before)
		if (wiki) {
			const close = line.text.slice(context.pos - line.from).startsWith(']]') ? '' : ']]'
			if (wiki.heading === null) {
				const index = await wikiIndex()
				if (index === null) {
					return null
				}
				const files = wiki.embed ? [...index.pages, ...index.images] : index.pages
				return { from: context.pos - wiki.target.length, options: wikilinkOptions(files, path(), close, index), validFor: /^[^[\]|#\n]*$/ }
			}
			const options = (await wikiHeadings(wiki.target)).map((heading) => ({ label: heading.text, apply: heading.text + close }))
			return { from: context.pos - wiki.heading.length, options, validFor: /^[^[\]|#\n]*$/ }
		}
		const link = linkContext(before)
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
