// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { join, linkDestination, parent } from '../paths.js'

/**
 * Images and files pasted or dropped into the editor: they are uploaded into the folder
 * `attachments` beside the page, and a link to each is written where they were dropped.
 */

/** The folder's name, beside the page. */
export const ATTACHMENTS = 'attachments'

/**
 * The folder a page's attachments go to.
 *
 * @param {string} page the page's wiki path
 */
export function attachmentFolder(page) {
	return join(parent(page), ATTACHMENTS)
}

/** @param {number} n */
const two = (n) => String(n).padStart(2, '0')

/**
 * The name a file gets: its own, but a pasted picture (the clipboard calls each `image.png`)
 * gets "Pasted image <date and time>", as Obsidian names them; characters a name may not
 * hold become `-`.
 *
 * @param {string} name the file's name ('' when it has none)
 * @param {string} type its MIME type
 * @param {Date} now
 */
export function attachmentName(name, type, now = new Date()) {
	const extension = (/\.([a-z0-9]+)$/i.exec(name)?.[1] ?? /^image\/([a-z0-9]+)/i.exec(type)?.[1] ?? 'bin').toLowerCase()
	if (name === '' || /^image\.[a-z0-9]+$/i.test(name)) {
		const stamp = `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`
		return `Pasted image ${stamp}.${extension === 'jpeg' ? 'jpg' : extension}`
	}
	// eslint-disable-next-line no-control-regex
	return name.replace(/[/\\\x00-\x1f]/g, '-').replace(/^\.+$/, '-')
}

/**
 * The names tried when one is taken: "a.png", "a 1.png", "a 2.png", ...
 *
 * @param {string} name
 * @param {number} attempt 0 for the name itself
 */
export function numbered(name, attempt) {
	if (attempt === 0) {
		return name
	}
	const dot = name.lastIndexOf('.')
	return dot > 0 ? `${name.slice(0, dot)} ${attempt}${name.slice(dot)}` : `${name} ${attempt}`
}

/**
 * The Markdown of an uploaded file, linked relative to the page: an image for pictures, a
 * link for everything else.
 *
 * @param {string} name the uploaded file's name
 * @param {string} type its MIME type
 */
export function attachmentMarkdown(name, type) {
	const destination = linkDestination(`${ATTACHMENTS}/${name}`)
	const text = name.replace(/[[\]]/g, '')
	return type.startsWith('image/') ? `![${text}](${destination})` : `[${text}](${destination})`
}

/**
 * Uploads a file into the page's attachments folder (made when missing), under the first
 * free name of `numbered()`.
 *
 * @param {object} io what talks to Nextcloud (api.js: `createFolder`, `upload`)
 * @param {(path: string) => Promise<unknown>} io.createFolder
 * @param {(path: string, file: Blob) => Promise<void>} io.upload refuses a taken name (412)
 * @param {string} page the page's wiki path
 * @param {File} file
 * @param {Date} now
 * @return {Promise<string>} the uploaded file's name
 */
export async function uploadAttachment(io, page, file, now = new Date()) {
	const folder = attachmentFolder(page)
	try {
		await io.createFolder(folder)
	} catch (error) {
		if (error.status !== 409) {
			throw error
		}
	}
	const name = attachmentName(file.name ?? '', file.type ?? '', now)
	for (let attempt = 0; attempt < 100; attempt++) {
		const candidate = numbered(name, attempt)
		try {
			await io.upload(join(folder, candidate), file)
			return candidate
		} catch (error) {
			if (error.status !== 412) {
				throw error
			}
		}
	}
	throw new Error('No free name')
}
