// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The editor's layouts (the API's setting `layout`, per user) and the one an editor opens
 * with. The layout is decided once, when the editor opens: resizing the window, typing or
 * the page's length never change it, only the user does.
 */

/** Every layout, in the menu's order. */
export const LAYOUTS = ['editor', 'preview', 'side', 'above', 'below']

/** From this width on two panes are shown; below it one at a time with a switch. */
export const WIDE = 768

/**
 * The layout an editor opens with. Below WIDE pixels the editor shows one pane at a time
 * with an Editor / Preview switch (starting with the preview if that is the user's layout);
 * the user's layout is kept for wider screens.
 *
 * @param {string} saved the user's choice ('' when none)
 * @param {number} width the window's width when the editor opens
 * @return {{layout: string, single: boolean, pane: 'editor'|'preview'}}
 */
export function initialLayout(saved, width) {
	const layout = LAYOUTS.includes(saved) ? saved : 'above'
	return { layout, single: width < WIDE, pane: layout === 'preview' ? 'preview' : 'editor' }
}

/**
 * Which panes a layout shows, and in which order.
 *
 * @param {string} layout
 * @param {boolean} single one pane at a time
 * @param {'editor'|'preview'} pane the pane the switch shows when single
 * @return {{editor: boolean, preview: boolean, direction: 'row'|'column', previewFirst: boolean}}
 */
export function panes(layout, single, pane = 'editor') {
	if (single) {
		return { editor: pane === 'editor', preview: pane === 'preview', direction: 'column', previewFirst: false }
	}
	return {
		editor: layout !== 'preview',
		preview: layout !== 'editor',
		direction: layout === 'side' ? 'row' : 'column',
		previewFirst: layout === 'below',
	}
}
