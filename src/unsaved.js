// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { reactive } from 'vue'

/**
 * Unsaved changes of the editor: while `dirty`, leaving the editor in any way (a link, the
 * tree, the back button, a new root) asks first, and closing the tab makes the browser ask.
 * App.vue shows the dialog while `asking`.
 */
export const unsaved = reactive({
	dirty: false,
	/** @type {((discard: boolean) => void)|null} */
	asking: null,
})

/**
 * Whether the editor may be left: true at once without unsaved changes, else the user's
 * answer ("Discard changes" true, "Keep editing" false).
 *
 * @return {Promise<boolean>}
 */
export function confirmLeave() {
	if (!unsaved.dirty) {
		return Promise.resolve(true)
	}
	unsaved.asking?.(false)
	return new Promise((resolve) => {
		unsaved.asking = resolve
	})
}

/** @param {boolean} discard the dialog's answer */
export function answer(discard) {
	const resolve = unsaved.asking
	unsaved.asking = null
	// The editor clears `dirty` when it goes; clearing it here would leave it false if the
	// editor stayed (its own watcher would not see a change).
	resolve?.(discard)
}

/**
 * The router's guard: a navigation that leaves the editor (another page, or the same page
 * without `?edit`) waits for confirmLeave(); a heading (`#id`) does not leave it.
 *
 * @param {import('vue-router').RouteLocationNormalized} to
 * @param {import('vue-router').RouteLocationNormalized} from
 */
export function leaveGuard(to, from) {
	if (to.path === from.path && ('edit' in to.query) === ('edit' in from.query)) {
		return true
	}
	return confirmLeave()
}

/** @param {BeforeUnloadEvent} event */
export function beforeUnload(event) {
	if (unsaved.dirty) {
		event.preventDefault()
		event.returnValue = ''
	}
}
