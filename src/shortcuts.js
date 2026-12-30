// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The app's keyboard shortcuts outside the editor's text: `/` focuses the search, `e` edits the
 * page shown, Escape leaves the editor. None of them works while text is typed somewhere (an
 * input, a text area, the editor), with Ctrl, Alt or Cmd, or while a dialog or menu is open.
 */

/** @param {EventTarget|null} target */
function typing(target) {
	if (!(target instanceof Element)) {
		return false
	}
	return !!target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')
}

/**
 * The shortcut a key press is, if any.
 *
 * @param {KeyboardEvent} event
 * @param {{editing: boolean, page: boolean}} state whether the editor is open, whether a page is shown
 * @param {Document} [doc]
 * @return {'search'|'edit'|'leave'|null}
 */
export function shortcutFor(event, state, doc = document) {
	if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) {
		return null
	}
	// A dialog or an open menu has the keys (Escape closes it).
	if (doc.querySelector('[role="dialog"][aria-modal="true"], .modal-mask, .v-popper__popper--shown')) {
		return null
	}
	if (event.key === 'Escape') {
		// In the navigation Escape is its own (a phone's drawer closes with it).
		const inNavigation = event.target instanceof Element && !!event.target.closest('#app-navigation-vue, .app-navigation')
		return state.editing && !typing(event.target) && !inNavigation ? 'leave' : null
	}
	if (typing(event.target)) {
		return null
	}
	if (event.key === '/') {
		return 'search'
	}
	if ((event.key === 'e' || event.key === 'E') && !event.shiftKey && state.page && !state.editing) {
		return 'edit'
	}
	return null
}
