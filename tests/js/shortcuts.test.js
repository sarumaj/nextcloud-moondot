// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { afterEach, describe, expect, it } from 'vitest'
import { shortcutFor } from '../../src/shortcuts.js'

/** A key press on an element (the body by default). */
function press(key, { target = document.body, ...modifiers } = {}) {
	const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...modifiers })
	Object.defineProperty(event, 'target', { value: target })
	return event
}
const viewing = { editing: false, page: true }
const editing = { editing: true, page: true }

afterEach(() => {
	document.body.innerHTML = ''
})

describe('shortcuts', () => {
	it('/ searches, e edits a page, Escape leaves the editor', () => {
		expect(shortcutFor(press('/'), viewing)).toBe('search')
		expect(shortcutFor(press('e'), viewing)).toBe('edit')
		expect(shortcutFor(press('E', { shiftKey: false }), viewing)).toBe('edit')
		expect(shortcutFor(press('Escape'), editing)).toBe('leave')
	})

	it('does nothing where it does not apply', () => {
		expect(shortcutFor(press('e'), editing)).toBe(null)
		expect(shortcutFor(press('e'), { editing: false, page: false })).toBe(null)
		expect(shortcutFor(press('Escape'), viewing)).toBe(null)
		expect(shortcutFor(press('x'), viewing)).toBe(null)
	})

	it('leaves the keys to typing, modifiers, dialogs and menus', () => {
		document.body.innerHTML = '<input id="i"><textarea id="t"></textarea><div contenteditable="true"><span id="c"></span></div>'
		for (const id of ['i', 't', 'c']) {
			const target = document.getElementById(id)
			expect(shortcutFor(press('/', { target }), viewing)).toBe(null)
			expect(shortcutFor(press('e', { target }), viewing)).toBe(null)
			expect(shortcutFor(press('Escape', { target }), editing)).toBe(null)
		}
		expect(shortcutFor(press('e', { ctrlKey: true }), viewing)).toBe(null)
		expect(shortcutFor(press('/', { metaKey: true }), viewing)).toBe(null)
		expect(shortcutFor(press('e', { altKey: true }), viewing)).toBe(null)
		const done = press('e')
		done.preventDefault()
		expect(shortcutFor(done, viewing)).toBe(null)
		document.body.innerHTML = '<nav id="app-navigation-vue"><button id="b"></button></nav>'
		expect(shortcutFor(press('Escape', { target: document.getElementById('b') }), editing)).toBe(null)
		expect(shortcutFor(press('/', { target: document.getElementById('b') }), viewing)).toBe('search')
		document.body.innerHTML = '<div role="dialog" aria-modal="true"></div>'
		expect(shortcutFor(press('e'), viewing)).toBe(null)
		expect(shortcutFor(press('Escape'), editing)).toBe(null)
	})
})
