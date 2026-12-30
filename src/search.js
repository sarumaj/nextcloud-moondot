// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { getCurrentUser } from '@nextcloud/auth'
import { reactive } from 'vue'
import { api } from './api.js'
import { parent } from './paths.js'

/**
 * The search of the navigation (parity S-5 to S-9): the query, its results from the API
 * (names, tags and aliases, contents; `#tag` only tags), asked 250 ms after the last key, an
 * older answer never replacing a newer one; the recent searches (the last ten whose result
 * was opened) in the browser.
 */

/** How long typing pauses before the search is asked. */
export const DELAY = 250
/** How many recent searches are kept. */
export const RECENT_MAX = 10
/** Per account: another account signed in later in the same browser does not see them. */
const recentKey = () => `moondot:recent-searches:${getCurrentUser()?.uid ?? ''}`

export const search = reactive({
	query: '',
	/** @type {{path: string, name: string, match: string, snippet: {before: string, match: string, after: string}|null, tags: string[]}[]} */
	results: [],
	/** The query the results are of. */
	resultsOf: '',
	loading: false,
	error: '',
	truncated: false,
	/** @type {string[]} */
	recent: readRecent(),
})

let timer = null
let controller = null

/**
 * Sets the query and asks for its results after DELAY (at once with `now`).
 *
 * @param {string} query
 * @param {boolean} now
 */
export function setQuery(query, now = false) {
	search.query = query
	clearTimeout(timer)
	controller?.abort()
	// No answer counts until the next question is asked, not even one already on its way.
	controller = null
	if (query.trim() === '') {
		Object.assign(search, { results: [], resultsOf: '', loading: false, error: '', truncated: false })
		return
	}
	search.loading = true
	timer = setTimeout(() => run(query.trim()), now ? 0 : DELAY)
}

/** @param {string} query */
async function run(query) {
	controller = new AbortController()
	const own = controller
	try {
		const answer = await api.search(query, own.signal)
		if (own !== controller) {
			return
		}
		Object.assign(search, { results: answer.results ?? [], resultsOf: query, truncated: !!answer.truncated, error: '', loading: false })
	} catch (error) {
		if (own !== controller || error.name === 'CanceledError' || error.code === 'ERR_CANCELED') {
			return
		}
		Object.assign(search, { results: [], resultsOf: query, error: error.response?.data?.message ?? error.message, loading: false })
	}
}

/** Clears the search (Escape, ×, a result opened). */
export function clearSearch() {
	setQuery('')
}

/**
 * A result was opened: its query becomes the first recent search.
 *
 * @param {string} query
 */
export function remember(query) {
	search.recent = addRecent(search.recent, query)
	writeRecent(search.recent)
}

/** @param {string} query */
export function forget(query) {
	search.recent = search.recent.filter((q) => q !== query)
	writeRecent(search.recent)
}

export function forgetAll() {
	search.recent = []
	writeRecent([])
}

/**
 * The recent searches with a query added first (once, case ignored), at most RECENT_MAX.
 *
 * @param {string[]} list
 * @param {string} query
 */
export function addRecent(list, query) {
	const trimmed = query.trim()
	if (trimmed === '') {
		return list
	}
	const lower = trimmed.toLocaleLowerCase()
	return [trimmed, ...list.filter((q) => q.toLocaleLowerCase() !== lower)].slice(0, RECENT_MAX)
}

function readRecent() {
	try {
		const saved = JSON.parse(localStorage.getItem(recentKey()) ?? '[]')
		return Array.isArray(saved) ? saved.filter((q) => typeof q === 'string').slice(0, RECENT_MAX) : []
	} catch {
		return []
	}
}

/** @param {string[]} list */
function writeRecent(list) {
	try {
		localStorage.setItem(recentKey(), JSON.stringify(list))
	} catch {
		// A full or blocked storage: the list lives until the page is left.
	}
}

/**
 * A result's folder as Markdown Wiki shows it: "." for the root.
 *
 * @param {string} path
 */
export function folderOf(path) {
	return parent(path) || '.'
}

/**
 * Whether the results shown are those of the query typed (not of one before it).
 */
export function resultsCurrent() {
	return !search.loading && search.resultsOf === search.query.trim()
}

/**
 * Whether a tag is one a query matched: for `#tag` the tag itself or one nested in it (as the
 * server matches), otherwise any tag containing the query.
 *
 * @param {string} tag
 * @param {string} query
 */
export function tagMatches(tag, query) {
	const q = query.trim().toLocaleLowerCase()
	const lower = tag.toLocaleLowerCase()
	if (q.startsWith('#')) {
		return lower === q.slice(1) || lower.startsWith(`${q.slice(1)}/`)
	}
	return q !== '' && lower.includes(q)
}

/**
 * A text cut around the first match of a query (case ignored), to show the match marked:
 * `[{text, mark}]`. A `#tag` query marks the tag without its `#`.
 *
 * @param {string} text
 * @param {string} query
 * @return {{text: string, mark: boolean}[]}
 */
export function markParts(text, query) {
	const needle = query.trim().replace(/^#/, '').toLocaleLowerCase()
	const lower = text.toLocaleLowerCase()
	// Lower case can change a text's length (İ): then the offsets would not fit, and nothing is marked.
	const at = needle === '' || lower.length !== text.length ? -1 : lower.indexOf(needle)
	if (at < 0) {
		return [{ text, mark: false }]
	}
	return [
		{ text: text.slice(0, at), mark: false },
		{ text: text.slice(at, at + needle.length), mark: true },
		{ text: text.slice(at + needle.length), mark: false },
	].filter((part) => part.text !== '')
}
