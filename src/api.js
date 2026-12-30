// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { getCurrentUser } from '@nextcloud/auth'
import axios from '@nextcloud/axios'
import { generateRemoteUrl, generateUrl } from '@nextcloud/router'

/** The app's JSON API (/apps/moondot/api/v1); @nextcloud/axios sends the CSRF token. */

/** A refusal of the API: `reason` is its word (conflict, not_found, ...), `data` its answer. */
export class ApiError extends Error {
	constructor(message, status, reason, data) {
		super(message)
		this.status = status
		this.reason = reason
		this.data = data
	}
}

const url = (endpoint) => generateUrl(`/apps/moondot/api/v1/${endpoint}`)

async function call(method, endpoint, { params, data } = {}) {
	try {
		const response = await axios.request({ method, url: url(endpoint), params, data })
		return response.data
	} catch (error) {
		const answer = error.response?.data ?? {}
		throw new ApiError(answer.message ?? error.message, error.response?.status ?? 0, answer.error ?? 'network', answer)
	}
}

export const api = {
	settings: () => call('GET', 'settings'),
	setSettings: (data) => call('PUT', 'settings', { data }),
	tree: (path, all) => call('GET', 'tree', { params: { path, all: all ? 1 : 0 } }),
	pages: () => call('GET', 'pages'),
	page: (path) => call('GET', 'page', { params: { path } }),
	savePage: (path, content, etag) => call('PUT', 'page', { data: { path, content, etag } }),
	createPage: (path) => call('POST', 'page', { data: { path } }),
	createFolder: (path) => call('POST', 'folder', { data: { path } }),
	move: (from, to) => call('POST', 'move', { data: { from, to } }),
	copy: (from) => call('POST', 'copy', { data: { from } }),
	remove: (path) => call('DELETE', 'node', { params: { path } }),
	backlinks: (path) => call('GET', 'backlinks', { params: { path } }),
	recent: () => call('GET', 'recent'),
	visit: (path) => call('POST', 'recent', { data: { path } }),
	favorites: () => call('GET', 'favorites'),
	search: (q, signal) => axios.get(url('search'), { params: { q }, signal }).then((r) => r.data),
}

/**
 * The WebDAV URL of a wiki file (images, downloads, uploads), from the root's path in Files.
 * generateRemoteUrl() works with and without pretty URLs.
 *
 * @param {string} root the wiki root's path in Files ('/Notes/Wiki')
 * @param {string} path the file's wiki path
 */
export function davUrl(root, path) {
	const uid = getCurrentUser()?.uid ?? ''
	// '.' and '..' stay as they are when encoded, and the browser would follow them out of the root.
	if (path.split('/').some((segment) => segment === '.' || segment === '..')) {
		throw new Error(`Not a wiki path: ${path}`)
	}
	const segments = [...root.split('/'), ...path.split('/')].filter(Boolean).map(encodeURIComponent)
	return `${generateRemoteUrl(`dav/files/${encodeURIComponent(uid)}`)}/${segments.join('/')}`
}

/**
 * Uploads a file through WebDAV, never over an existing one (`If-None-Match: *`): a name
 * that is taken is refused with status 412.
 *
 * @param {string} root the wiki root's path in Files
 * @param {string} path the new file's wiki path
 * @param {Blob} file
 */
export async function upload(root, path, file) {
	try {
		await axios.put(davUrl(root, path), file, {
			headers: { 'If-None-Match': '*', 'Content-Type': file.type || 'application/octet-stream' },
		})
	} catch (error) {
		const status = error.response?.status ?? 0
		throw new ApiError(error.message, status, status === 412 ? 'exists' : 'upload', {})
	}
}

/**
 * Marks a wiki file or folder as a favourite or not, as Files does: WebDAV's `oc:favorite`,
 * so Files' star and the wiki's are the same.
 *
 * @param {string} root the wiki root's path in Files
 * @param {string} path the wiki path
 * @param {boolean} favorite
 */
export async function setFavorite(root, path, favorite) {
	const body = '<?xml version="1.0"?>\n'
		+ '<d:propertyupdate xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns">'
		+ `<d:set><d:prop><oc:favorite>${favorite ? 1 : 0}</oc:favorite></d:prop></d:set>`
		+ '</d:propertyupdate>'
	let response
	try {
		response = await axios.request({ method: 'PROPPATCH', url: davUrl(root, path), data: body, headers: { 'Content-Type': 'application/xml; charset=utf-8' } })
	} catch (error) {
		throw new ApiError(error.message, error.response?.status ?? 0, 'favorite', {})
	}
	const failed = propertyFailure(response.data)
	if (failed !== null) {
		throw new ApiError(failed, 207, 'favorite', {})
	}
}

/**
 * A PROPPATCH's answer is 207 Multi-Status even when the property was refused: the status of
 * each property (`d:propstat/d:status`) tells. Null when every one is 2xx, else the first other.
 *
 * @param {string} xml the answer
 * @return {string|null}
 */
export function propertyFailure(xml) {
	if (typeof xml !== 'string' || xml === '') {
		return null
	}
	const document = new DOMParser().parseFromString(xml, 'application/xml')
	for (const status of document.getElementsByTagNameNS('DAV:', 'status')) {
		const text = status.textContent?.trim() ?? ''
		if (!/^HTTP\/\d(?:\.\d)? 2\d\d\b/.test(text)) {
			return text
		}
	}
	return null
}
