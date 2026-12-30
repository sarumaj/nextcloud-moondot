// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { showError, showSuccess } from '@nextcloud/dialogs'
import { reactive } from 'vue'
import { isNavigationFailure } from 'vue-router'
import { api, upload as davUpload, davUrl } from '../api.js'
import { n, t } from '../l10n.js'
import { basename, join, parent } from '../paths.js'
import { router, routeTo } from '../router.js'
import { changed, loadFolder, renamed, reveal, store } from '../store.js'
import { shown, shownItem } from './current.js'
import { isWithin, markdownLink, movedPath, pageFileName, renamedName, uploadPlan } from './names.js'
import { retryLocked } from './retry.js'

/**
 * The file actions of the tree's menus, the create menu and drag and drop: each asks what it
 * needs in a dialog (FileDialogs.vue shows `dialog.current`), calls the API, updates the tree
 * and the URL, and says what happened in a toast (Nextcloud's, parity M-14).
 */

/** The dialog asked for, with the function that answers it (null when closed). */
export const dialog = reactive({ current: null })

/**
 * Opens a dialog and waits for its answer (null when cancelled).
 *
 * @param {string} kind create, rename, move, delete, properties
 * @param {object} props what the dialog shows
 */
function ask(kind, props) {
	dialog.current?.resolve(null)
	return new Promise((resolve) => {
		dialog.current = { kind, ...props, resolve }
	})
}

/** @param {unknown} answer the dialog's answer (null: cancelled) */
export function answerDialog(answer) {
	const current = dialog.current
	dialog.current = null
	current?.resolve(answer)
}

/**
 * Runs an action of the API; a refusal becomes a toast.
 *
 * @param {() => Promise<unknown>} action
 */
async function attempt(action) {
	try {
		return await action()
	} catch (error) {
		showError(error.message || t('The operation failed.'))
		return undefined
	}
}

/**
 * Before an item that holds the page shown in the editor moves or goes, the editor is left
 * (to the page's view): the unsaved changes dialog asks on the way, and nothing typed while
 * the action runs can be lost, as the editor is gone by then.
 *
 * @param {string} path the item
 * @return {Promise<boolean>} whether the action may go on
 */
async function leaveEditorFor(path) {
	const route = router.currentRoute.value
	if (!('edit' in route.query) || !isWithin(shownItem(), path)) {
		return true
	}
	const failure = await router.push(routeTo(shownItem(), 'item', route.hash))
	return !isNavigationFailure(failure)
}

/**
 * After an item moved or went: the URL of what is shown follows (or goes to the folder above),
 * looked at again now, as the user may have gone elsewhere meanwhile.
 *
 * @param {string} from the item's old path
 * @param {string|null} to its new path, null when it was deleted
 */
function follow(from, to) {
	const route = router.currentRoute.value
	const current = shown()
	if (!isWithin(current.path, from)) {
		return
	}
	if (to === null) {
		router.push(routeTo(parent(from), 'folder'))
	} else {
		router.replace(routeTo(movedPath(current.path, from, to), current.type, route.hash, route.query))
	}
}

/**
 * "New Markdown file": a name and a folder, then the page opens in the editor.
 *
 * @param {string} folder where it goes first
 * @param {string} [name] the name filled in (a wikilink to a page not written yet)
 */
export async function newPage(folder = store.currentFolder, name = '') {
	const answer = await ask('create', { type: 'page', folder, name })
	if (!answer) {
		return
	}
	const path = join(answer.folder, pageFileName(answer.name))
	if (await attempt(() => api.createPage(path)) === undefined) {
		return
	}
	await changed()
	await reveal(path)
	router.push(routeTo(path, 'item', '', { edit: null }))
}

/**
 * "New folder": a name and a folder, then it opens in the tree and the folder view.
 *
 * @param {string} folder where it goes first
 */
export async function newFolder(folder = store.currentFolder) {
	const answer = await ask('create', { type: 'folder', folder })
	if (!answer) {
		return
	}
	const path = join(answer.folder, answer.name.trim())
	if (await attempt(() => api.createFolder(path)) === undefined) {
		return
	}
	await changed()
	await reveal(path, true)
	store.currentFolder = path
	router.push(routeTo(path, 'folder'))
}

/**
 * Moves or renames an item and follows it: the tree's open folders and the URL go along.
 *
 * @param {{path: string, name: string}} entry
 * @param {string} to
 * @return {Promise<boolean>} whether it moved
 */
async function moveTo(entry, to) {
	if (!(await leaveEditorFor(entry.path))) {
		return false
	}
	if (await attempt(() => retryLocked(() => api.move(entry.path, to))) === undefined) {
		return false
	}
	renamed(entry.path, to)
	await changed()
	await Promise.all([...store.expanded].filter((path) => isWithin(path, to)).map((path) => loadFolder(path)))
	follow(entry.path, to)
	return true
}

/** @param {{path: string, name: string, type: string}} entry */
export async function rename(entry) {
	const answer = await ask('rename', { entry })
	if (!answer) {
		return
	}
	const to = join(parent(entry.path), renamedName(entry, answer.name))
	if (to !== entry.path) {
		await moveTo(entry, to)
	}
}

/** @param {{path: string, name: string, type: string}} entry */
export async function move(entry) {
	const folder = await ask('move', { entry })
	if (folder === null || folder === undefined) {
		return
	}
	if (await moveTo(entry, join(folder, basename(entry.path)))) {
		showSuccess(t('Moved "{name}" to "{folder}".', { name: entry.name, folder: folder === '' ? store.settings.rootName : basename(folder) }))
	}
}

/**
 * Drag and drop in the tree: moves without asking (parity M-9).
 *
 * @param {{path: string, name: string}} entry
 * @param {string} folder
 */
export async function dropInto(entry, folder) {
	if (await moveTo(entry, join(folder, basename(entry.path)))) {
		showSuccess(t('Moved "{name}" to "{folder}".', { name: entry.name, folder: folder === '' ? store.settings.rootName : basename(folder) }))
	}
}

/** @param {{path: string, name: string}} entry */
export async function duplicate(entry) {
	const copy = await attempt(() => api.copy(entry.path))
	if (copy) {
		await changed()
		showSuccess(t('Duplicated as "{name}".', { name: copy.name }))
	}
}

/** @param {{path: string, name: string, type: string}} entry */
export async function remove(entry) {
	if (!(await ask('delete', { entry })) || !(await leaveEditorFor(entry.path))) {
		return
	}
	if (await attempt(() => retryLocked(() => api.remove(entry.path))) === undefined) {
		return
	}
	if (isWithin(store.currentFolder, entry.path)) {
		store.currentFolder = parent(entry.path)
	}
	await changed()
	follow(entry.path, null)
	showSuccess(t('"{name}" was moved to the trash bin.', { name: entry.name }))
}

/**
 * Downloads a file, or a folder as a ZIP (Nextcloud's WebDAV `?accept=zip`).
 *
 * @param {{path: string, name: string, type: string}} entry
 */
export function download(entry) {
	const link = document.createElement('a')
	link.href = davUrl(store.settings.root, entry.path) + (entry.type === 'folder' ? '?accept=zip' : '')
	link.download = entry.type === 'folder' ? `${entry.name}.zip` : entry.name
	document.body.appendChild(link)
	link.click()
	link.remove()
}

/**
 * @param {string} text
 * @param {string} done the toast
 */
async function copy(text, done) {
	try {
		if (!window.isSecureContext || !navigator.clipboard) {
			throw new Error('no clipboard')
		}
		// A browser may leave the promise open while it asks for permission.
		await Promise.race([
			navigator.clipboard.writeText(text),
			new Promise((resolve, reject) => setTimeout(() => reject(new Error('timeout')), 3000)),
		])
		showSuccess(done)
	} catch {
		// Without the clipboard (no HTTPS): the text to copy by hand.
		window.prompt(t('Copy'), text)
	}
}

/** "Copy path": the wiki path. @param {{path: string}} entry */
export function copyPath(entry) {
	return copy(entry.path, t('Path copied.'))
}

/** "Copy Markdown link": relative to the page shown. @param {{path: string}} entry */
export function copyLink(entry) {
	return copy(markdownLink(entry.path, shownItem()), t('Markdown link copied.'))
}

/** @param {object} entry */
export function properties(entry) {
	return ask('properties', { entry })
}

/**
 * Uploads files into a folder, never over existing ones (taken names are reported); a
 * folder's files come with their relative paths, and its folders are made first.
 *
 * @param {string} folder
 * @param {{file: File, name: string, relativePath?: string}[]} items
 */
export async function uploadInto(folder, items) {
	if (items.length === 0) {
		return
	}
	// The root at the start: a root changed meanwhile ends the upload, not mixes two wikis.
	const root = store.settings.root
	const plan = uploadPlan(folder, items)
	if (plan.refused.length > 0) {
		showError(t('Not uploaded, not a name a file can have here: {names}', { names: plan.refused.join(', ') }))
	}
	for (const path of plan.folders) {
		if (store.settings.root !== root) {
			return
		}
		try {
			await api.createFolder(path)
		} catch (error) {
			if (error.status !== 409) {
				showError(error.message)
				return
			}
		}
	}
	const taken = []
	let uploaded = 0
	for (const { path, index } of plan.files) {
		if (store.settings.root !== root) {
			return
		}
		try {
			await davUpload(root, path, items[index].file)
			uploaded++
		} catch (error) {
			if (error.status === 412) {
				taken.push(basename(path))
			} else {
				showError(t('"{name}" could not be uploaded: {error}', { name: basename(path), error: error.message }))
			}
		}
	}
	await changed()
	if (folder !== '') {
		await reveal(folder, true)
	}
	if (uploaded > 0) {
		showSuccess(n('{count} file uploaded.', '{count} files uploaded.', uploaded, { count: uploaded }))
	}
	if (taken.length > 0) {
		showError(t('Not uploaded, the name is taken already: {names}', { names: taken.join(', ') }))
	}
}

/**
 * "Upload file" and "Upload folder": the browser's file chooser.
 *
 * @param {string} folder
 * @param {boolean} directory a folder with everything in it
 */
export function chooseUpload(folder = store.currentFolder, directory = false) {
	const input = document.createElement('input')
	input.type = 'file'
	input.multiple = true
	input.webkitdirectory = directory
	input.addEventListener('change', () => {
		const items = [...(input.files ?? [])].map((file) => ({ file, name: file.name, relativePath: file.webkitRelativePath }))
		uploadInto(folder, items)
	})
	input.click()
}

/**
 * The files of a drop from the computer, folders walked (`webkitGetAsEntry`).
 *
 * @param {DataTransfer} data
 * @return {Promise<{file: File, name: string, relativePath: string}[]>}
 */
export async function droppedFiles(data) {
	const entries = [...(data.items ?? [])].map((item) => item.webkitGetAsEntry?.()).filter(Boolean)
	if (entries.length === 0) {
		return [...(data.files ?? [])].map((file) => ({ file, name: file.name, relativePath: file.name }))
	}
	const result = []
	const walk = async (entry, prefix) => {
		if (entry.isFile) {
			const file = await new Promise((resolve, reject) => entry.file(resolve, reject))
			result.push({ file, name: file.name, relativePath: prefix + file.name })
		} else if (entry.isDirectory) {
			const reader = entry.createReader()
			// readEntries gives a part at a time, until an empty part.
			for (;;) {
				const part = await new Promise((resolve, reject) => reader.readEntries(resolve, reject))
				if (part.length === 0) {
					break
				}
				for (const child of part) {
					await walk(child, `${prefix}${entry.name}/`)
				}
			}
		}
	}
	for (const entry of entries) {
		await walk(entry, '')
	}
	return result
}
