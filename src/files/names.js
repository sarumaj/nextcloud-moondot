// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { basename, isPage, join, linkDestination, pageTitle, parent, relative } from '../paths.js'

/**
 * Names and paths of the file actions (create, rename, move, upload), as pure functions; the
 * server checks names again (WikiRoot), these only catch mistakes before a request.
 */

/**
 * What is wrong with a name typed for a file or folder, or '' when nothing: empty, `.` or
 * `..`, a slash or backslash, control characters. `v1..2.md` is a good name (parity M-11).
 *
 * @param {string} name
 * @return {''|'empty'|'dots'|'slash'|'control'}
 */
export function nameProblem(name) {
	if (name.trim() === '') {
		return 'empty'
	}
	if (name === '.' || name === '..') {
		return 'dots'
	}
	if (/[/\\]/.test(name)) {
		return 'slash'
	}
	// eslint-disable-next-line no-control-regex
	if (/[\x00-\x1f\x7f]/.test(name)) {
		return 'control'
	}
	return ''
}

/**
 * Whether a wiki path is one the server takes: '' (the root) or names without problems
 * joined by `/`.
 *
 * @param {string} path
 */
export function validPath(path) {
	return path === '' || path.split('/').every((segment) => nameProblem(segment) === '')
}

/**
 * A new page's file name: `.md` added unless it ends in `.md` or `.markdown` already.
 *
 * @param {string} name as typed
 */
export function pageFileName(name) {
	const trimmed = name.trim()
	return isPage(trimmed) ? trimmed : `${trimmed}.md`
}

/**
 * The name a rename gives: a page keeps its extension when the new name has none (parity M-8).
 *
 * @param {{name: string, type: string}} entry
 * @param {string} name as typed
 */
export function renamedName(entry, name) {
	const trimmed = name.trim()
	if (entry.type === 'file' && isPage(entry.name) && !isPage(trimmed)) {
		return `${trimmed}${/\.[^.]+$/.exec(entry.name)[0]}`
	}
	return trimmed
}

/**
 * The text a rename dialog starts with, and the part selected: the name without a page's
 * extension.
 *
 * @param {{name: string, type: string}} entry
 * @return {{value: string, end: number}}
 */
export function renameStart(entry) {
	const value = entry.name
	const dot = value.lastIndexOf('.')
	return { value, end: entry.type === 'file' && dot > 0 ? dot : value.length }
}

/**
 * Whether an item may be moved into a folder: not into itself or below itself, and not where
 * it is already.
 *
 * @param {string} from the item's wiki path
 * @param {string} folder the target folder's wiki path ('' the root)
 * @return {''|'self'|'same'} the reason it may not, '' when it may
 */
export function moveProblem(from, folder) {
	if (folder === from || folder.startsWith(`${from}/`)) {
		return 'self'
	}
	if (parent(from) === folder) {
		return 'same'
	}
	return ''
}

/**
 * Where a path is after an item moved: the path itself, or a path inside a moved folder,
 * goes along; any other path stays.
 *
 * @param {string} path
 * @param {string} from
 * @param {string} to
 */
export function movedPath(path, from, to) {
	if (path === from) {
		return to
	}
	return path.startsWith(`${from}/`) ? to + path.slice(from.length) : path
}

/**
 * Whether a path is the item or inside it.
 *
 * @param {string} path
 * @param {string} item
 */
export function isWithin(path, item) {
	return path === item || (item === '' ? path !== '' : path.startsWith(`${item}/`))
}

/**
 * "Copy Markdown link": a link to an item from the page shown (or from the root).
 *
 * @param {string} target the item's wiki path
 * @param {string} fromPage the page shown ('' none)
 */
export function markdownLink(target, fromPage) {
	const name = pageTitle(basename(target)).replace(/[[\]]/g, '')
	return `[${name}](${linkDestination(relative(fromPage, target))})`
}

/**
 * What an upload creates: the folders (parents first) and each file's wiki path, from the
 * files' relative paths (a folder chosen or dropped: `Folder/sub/a.png`; a file: its name).
 * A file whose relative path is not a valid wiki path (`..`, `.`, empty segments) is left out
 * and named in `refused`, as is everything when the folder itself is not valid.
 *
 * @param {string} folder the folder uploaded into
 * @param {{name: string, relativePath?: string}[]} files
 * @return {{folders: string[], files: {path: string, index: number}[], refused: string[]}}
 */
export function uploadPlan(folder, files) {
	const folders = new Set()
	const planned = []
	const refused = []
	files.forEach((file, index) => {
		const relativePath = file.relativePath || file.name
		if (!validPath(folder) || relativePath === '' || !validPath(relativePath)) {
			refused.push(relativePath || file.name)
			return
		}
		const parts = relativePath.split('/')
		let current = folder
		for (const part of parts.slice(0, -1)) {
			current = join(current, part)
			folders.add(current)
		}
		planned.push({ path: join(current, parts.at(-1)), index })
	})
	return { folders: [...folders].sort((a, b) => a.split('/').length - b.split('/').length), files: planned, refused }
}
