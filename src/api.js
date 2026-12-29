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
	const segments = [...root.split('/'), ...path.split('/')].filter(Boolean).map(encodeURIComponent)
	return `${generateRemoteUrl(`dav/files/${encodeURIComponent(uid)}`)}/${segments.join('/')}`
}
