// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { generateUrl } from '@nextcloud/router'
import { createRouter, createWebHistory } from 'vue-router'
import { leaveGuard } from './unsaved.js'

/**
 * The app's URLs: /apps/moondot/ (the root folder), /apps/moondot/p/<wiki path> (a page or
 * another file), /apps/moondot/p/<folder>/ (a folder: the trailing slash), each with an
 * optional #heading. The PHP route answers all of them with the app's page.
 */
export const router = createRouter({
	history: createWebHistory(base()),
	routes: [
		{ path: '/', name: 'root', component: { render: () => null } },
		{ path: '/p/:path(.*)', name: 'item', component: { render: () => null } },
	],
	scrollBehavior: () => false,
})

router.beforeEach(leaveGuard)

/**
 * The app's base as the browser has it: with /index.php or without (both reach the app when
 * pretty URLs are on), so that a link of either kind opens its page.
 */
function base() {
	const match = /^(.*?\/apps\/moondot)(?:\/|$)/.exec(window.location.pathname)
	return match ? match[1] : generateUrl('/apps/moondot')
}

/**
 * What a route shows: {type: 'folder'|'item', path}.
 *
 * @param {import('vue-router').RouteLocationNormalized} route
 */
export function target(route) {
	if (route.name !== 'item') {
		return { type: 'folder', path: '' }
	}
	const raw = Array.isArray(route.params.path) ? route.params.path.join('/') : route.params.path ?? ''
	return raw.endsWith('/') || raw === ''
		? { type: 'folder', path: raw.replace(/\/+$/, '') }
		: { type: 'item', path: raw }
}

/**
 * The route of a wiki path (as a path string: a param would have its slashes encoded).
 *
 * @param {string} path
 * @param {'folder'|'item'} type
 * @param {string} hash '#heading' or ''
 * @param {Record<string, string|null>} [query] `{edit: null}` for the editor (`?edit`)
 */
export function routeTo(path, type = 'item', hash = '', query = undefined) {
	if (type === 'folder' && path === '') {
		return { path: '/', hash, query }
	}
	const encoded = path.split('/').map(encodeURIComponent).join('/')
	return { path: `/p/${encoded}${type === 'folder' ? '/' : ''}`, hash, query }
}

/**
 * The app's URL of a page (rendered links).
 *
 * @param {string} path
 */
export function pageHref(path) {
	return router.resolve(routeTo(path)).href
}
