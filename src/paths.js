// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Wiki paths in the browser, as the API has them: relative to the wiki root,
 * '/'-separated, no leading or trailing slash; '' is the root.
 */

const PAGE = /\.(md|markdown)$/i

/** @param {string} path */
export function isPage(path) {
	return PAGE.test(path)
}

/** @param {string} path */
export function parent(path) {
	const slash = path.lastIndexOf('/')
	return slash < 0 ? '' : path.slice(0, slash)
}

/** @param {string} path */
export function basename(path) {
	return path.slice(path.lastIndexOf('/') + 1)
}

/**
 * @param {string} folder
 * @param {string} name
 */
export function join(folder, name) {
	return folder === '' ? name : `${folder}/${name}`
}

/**
 * The name without its page extension ("Recipes.md" → "Recipes").
 *
 * @param {string} name
 */
export function pageTitle(name) {
	return name.replace(PAGE, '')
}

/**
 * Every folder from the root down to the path's folder (not the path itself).
 *
 * @param {string} path
 */
export function ancestors(path) {
	const parts = path.split('/').slice(0, -1)
	return parts.map((_, i) => parts.slice(0, i + 1).join('/'))
}

/**
 * Resolves a link or image source written in a page against the page's folder: '/x' from
 * the wiki root, else relative; '..' may not leave the root (null then).
 *
 * @param {string} pagePath the page's wiki path
 * @param {string} target the link's path part, URL-decoded
 * @return {string|null}
 */
export function resolve(pagePath, target) {
	const segments = target.startsWith('/') ? [] : parent(pagePath).split('/').filter(Boolean)
	for (const segment of target.split('/')) {
		if (segment === '' || segment === '.') {
			continue
		}
		if (segment === '..') {
			if (segments.length === 0) {
				return null
			}
			segments.pop()
			continue
		}
		segments.push(segment)
	}
	return segments.join('/')
}

/**
 * The relative path from a page's folder to a target (for "Copy Markdown link").
 *
 * @param {string} fromPage the page the link is written in ('' for the root)
 * @param {string} target the wiki path linked to
 */
export function relative(fromPage, target) {
	const from = fromPage === '' ? [] : parent(fromPage).split('/').filter(Boolean)
	const to = target.split('/')
	let common = 0
	while (common < from.length && common < to.length - 1 && from[common] === to[common]) {
		common++
	}
	return [...from.slice(common).map(() => '..'), ...to.slice(common)].join('/')
}

/**
 * A path as a Markdown link's destination: the characters that would end or change the
 * link (spaces, brackets, `#`, `?`, `%`, `&` of an HTML entity, `:` of a URL scheme)
 * percent-encoded, the rest as it is; the renderer decodes it again.
 *
 * @param {string} path
 */
export function linkDestination(path) {
	// encodeURIComponent() leaves brackets as they are.
	const brackets = { '(': '%28', ')': '%29' }
	return path.replace(/[\s()<>[\]#?%&:\\]/g, (c) => brackets[c] ?? encodeURIComponent(c))
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

/**
 * The one order of the wiki, in the tree, the folder view and previous/next: folders
 * first, then names in natural order (numbers by value), case and accents ignored.
 *
 * @param {{name: string, type: string}} a
 * @param {{name: string, type: string}} b
 */
export function compareEntries(a, b) {
	if (a.type !== b.type) {
		return a.type === 'folder' ? -1 : 1
	}
	return collator.compare(a.name, b.name) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
}

/**
 * Wiki paths of pages in tree order: depth first, a folder's subfolders before its pages.
 *
 * @param {string} a
 * @param {string} b
 */
export function comparePaths(a, b) {
	const x = a.split('/')
	const y = b.split('/')
	for (let i = 0; i < Math.min(x.length, y.length); i++) {
		if (x[i] === y[i]) {
			continue
		}
		const xFolder = i < x.length - 1
		const yFolder = i < y.length - 1
		return compareEntries({ name: x[i], type: xFolder ? 'folder' : 'file' }, { name: y[i], type: yFolder ? 'folder' : 'file' })
	}
	return x.length - y.length
}
