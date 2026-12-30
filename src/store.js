// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { reactive, toRaw } from 'vue'
import { api } from './api.js'
import { movedPath } from './files/names.js'
import { ancestors, compareEntries, comparePaths } from './paths.js'

/**
 * The wiki's state, shared by the components: the settings, the tree's folders (loaded when
 * opened, which ones are open kept per root in localStorage), the view (Markdown or All
 * files) and the pages for previous and next.
 */
export const store = reactive({
	ready: false,
	/** @type {{root: string, rootName: string, layout: string}} */
	settings: { root: '', rootName: '', layout: '' },
	error: '',
	/** 'markdown' (folders and pages) or 'all' (every file) */
	view: localStorage.getItem('moondot:view') === 'all' ? 'all' : 'markdown',
	/** @type {Record<string, {entries: object[], loading: boolean, error: string}>} folder path → entries */
	folders: Object.create(null),
	/** @type {Set<string>} open folders */
	expanded: new Set(),
	/** The folder new pages and uploads go to: the last one clicked, or the shown item's. */
	currentFolder: '',
	/** @type {string[]|null} every page, tree order (loaded when first needed) */
	pages: null,
	/** @type {string[]|null} every image (wikilinks embed them by name), loaded with the pages */
	images: null,
	/** The tree entry being dragged in the tree (drag and drop), else null. */
	dragging: null,
})

const expandedKey = () => `moondot:expanded:${store.settings.root}`

function saveExpanded() {
	localStorage.setItem(expandedKey(), JSON.stringify([...store.expanded]))
}

export async function loadSettings() {
	store.settings = await api.settings()
	restoreExpanded()
	store.ready = true
}

function restoreExpanded() {
	try {
		const saved = JSON.parse(localStorage.getItem(expandedKey()) ?? '[]')
		store.expanded = new Set(Array.isArray(saved) ? saved.filter((p) => typeof p === 'string') : [])
	} catch {
		store.expanded = new Set()
	}
}

/** @param {string} root the new root's path in Files */
export async function setRoot(root) {
	store.settings = await api.setSettings({ root })
	store.folders = Object.create(null)
	forgetPages()
	restoreExpanded()
	// The same root chosen again does not change the setting: load it here, not by a watcher.
	await loadFolder('')
	await Promise.all([...store.expanded].map((path) => loadFolder(path)))
}

/** Per folder, the newest request: an older answer that comes later is dropped. */
const generations = new Map()

/**
 * Loads a folder's entries (again when `force`).
 *
 * @param {string} path
 * @param {boolean} force
 */
export async function loadFolder(path, force = false) {
	const current = store.folders[path]
	if (current && !force && (current.loading || !current.error)) {
		return
	}
	const generation = (generations.get(path) ?? 0) + 1
	generations.set(path, generation)
	store.folders[path] = { entries: current?.entries ?? [], loading: true, error: '' }
	try {
		const { entries } = await api.tree(path, store.view === 'all')
		if (generations.get(path) !== generation) {
			return
		}
		store.folders[path] = { entries: entries.sort(compareEntries), loading: false, error: '' }
	} catch (error) {
		if (generations.get(path) !== generation) {
			return
		}
		store.folders[path] = { entries: [], loading: false, error: error.message }
		if (error.status === 404 && path !== '') {
			store.expanded.delete(path)
			saveExpanded()
		}
	}
}

/** Reloads every loaded folder (after a change, or the view switched). */
export async function reloadFolders() {
	const paths = Object.keys(store.folders)
	await Promise.all(paths.map((path) => loadFolder(path, true)))
}

/** @param {string} path */
export async function toggleFolder(path) {
	if (store.expanded.has(path)) {
		store.expanded.delete(path)
	} else {
		store.expanded.add(path)
		await loadFolder(path)
	}
	saveExpanded()
}

/**
 * Opens the folders down to a path (a deep link, a search result).
 *
 * @param {string} path
 * @param {boolean} self whether the path is a folder that opens too
 */
export async function reveal(path, self = false) {
	for (const folder of self && path ? [...ancestors(path), path] : ancestors(path)) {
		store.expanded.add(folder)
		await loadFolder(folder)
	}
	saveExpanded()
}

/** @param {'markdown'|'all'} view */
export async function setView(view) {
	store.view = view
	localStorage.setItem('moondot:view', view)
	await reloadFolders()
}

let pagesRequest = null
let pagesGeneration = 0
let index = null

/**
 * Every page, for previous and next and the wikilinks (with the images). One request at a
 * time; an answer for a root or a state of the files that is gone is dropped.
 *
 * @param {boolean} [force] ask again even when they are loaded
 * @return {Promise<string[]>}
 */
export function loadPages(force = false) {
	if (!force && pagesRequest !== null) {
		return pagesRequest
	}
	if (!force && store.pages !== null) {
		return Promise.resolve(store.pages)
	}
	const generation = ++pagesGeneration
	const request = api.pages().then(({ pages, images }) => {
		if (generation !== pagesGeneration) {
			return pagesRequest ?? store.pages
		}
		store.images = images ?? []
		store.pages = pages.sort(comparePaths)
		return store.pages
	}).finally(() => {
		if (pagesRequest === request) {
			pagesRequest = null
		}
	})
	pagesRequest = request
	return request
}

/** Forgets the pages (another root): answers on their way are dropped. */
function forgetPages() {
	pagesGeneration++
	pagesRequest = null
	store.pages = null
	store.images = null
}

/**
 * The files wikilinks are found in, or null while they are not loaded (loadPages()). The same
 * object (of the plain arrays) as long as they do not change, so its lookup is built once.
 *
 * @return {import('./markdown/wikilinks.js').WikiIndex|null}
 */
export function wikiIndex() {
	if (store.pages === null || store.images === null) {
		return null
	}
	const pages = toRaw(store.pages)
	const images = toRaw(store.images)
	if (index?.pages !== pages || index?.images !== images) {
		index = { pages, images }
	}
	return index
}

/**
 * After a create, move, copy or delete: the tree again, and the pages when they were loaded
 * (the old ones serve until the new ones are there).
 */
export async function changed() {
	if (store.pages !== null || pagesRequest !== null) {
		loadPages(true).catch(() => {})
	}
	await reloadFolders()
}

/**
 * After a move or rename: the open folders and the current folder go along with it.
 *
 * @param {string} from
 * @param {string} to
 */
export function renamed(from, to) {
	store.expanded = new Set([...store.expanded].map((path) => movedPath(path, from, to)))
	store.currentFolder = movedPath(store.currentFolder, from, to)
	for (const path of Object.keys(store.folders)) {
		if (path === from || path.startsWith(`${from}/`)) {
			delete store.folders[path]
			// Answers still on their way are for the old path.
			generations.set(path, (generations.get(path) ?? 0) + 1)
		}
	}
	saveExpanded()
}
