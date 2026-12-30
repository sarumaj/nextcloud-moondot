// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { isPage } from '../paths.js'

/**
 * The actions of a tree row's menu (right click or `⋯`), in Markdown Wiki's groups (parity
 * M-5 to M-7), without what the user's permissions on the item do not allow. `null` is a
 * separator.
 *
 * @param {{type: string, name: string, permissions?: {update?: boolean, create?: boolean, delete?: boolean}}} entry
 * @return {(string|null)[]} action ids
 */
export function menuActions(entry) {
	const can = entry.permissions ?? {}
	const folder = entry.type === 'folder'
	const page = !folder && isPage(entry.name)
	const groups = [
		['open', page && can.update ? 'edit' : null, 'favorite'],
		folder && can.create ? ['newPage', 'newFolder', 'uploadFile', 'uploadFolder'] : [],
		[
			can.delete ? 'rename' : null,
			'copyPath',
			page ? 'copyLink' : null,
			can.delete ? 'move' : null,
			'duplicate',
			'download',
		],
		['properties', can.delete ? 'delete' : null],
	]
	const actions = []
	for (const group of groups.map((g) => g.filter(Boolean)).filter((g) => g.length > 0)) {
		if (actions.length > 0) {
			actions.push(null)
		}
		actions.push(...group)
	}
	return actions
}
