// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { getFilePickerBuilder, showError } from '@nextcloud/dialogs'
import { isNavigationFailure, NavigationFailureType } from 'vue-router'
import { t } from './l10n.js'
import { router } from './router.js'
import { setRoot, store } from './store.js'

/**
 * Nextcloud's file picker for folders only; the chosen folder becomes the wiki root and the
 * app shows it. Unsaved changes are asked about by the router's guard on the way.
 */
export async function chooseRoot() {
	let path
	try {
		path = await getFilePickerBuilder(t('Choose the Moondot folder'))
			.setMultiSelect(false)
			.allowDirectories(true)
			// Only folders are shown; the folder open in the picker is the one chosen.
			.setFilter((node) => node.type === 'folder')
			.startAt(store.folders['']?.error ? '/' : (store.settings.root || '/'))
			.addButton({ label: t('Select folder'), variant: 'primary', callback: () => {} })
			.build()
			.pick()
	} catch {
		return // closed
	}
	const failure = await router.push({ path: '/' })
	if (isNavigationFailure(failure, NavigationFailureType.aborted)) {
		return // the user stayed with unsaved changes
	}
	try {
		await setRoot(path)
	} catch (error) {
		showError(error.message)
	}
}
