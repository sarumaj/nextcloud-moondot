// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { router, target } from '../router.js'

/** What the app shows now: `{type: 'folder'|'item', path}` (router.js's target()). */
export function shown() {
	return target(router.currentRoute.value)
}

/** The wiki path of the page or file shown, '' when a folder is. */
export function shownItem() {
	const current = shown()
	return current.type === 'item' ? current.path : ''
}
