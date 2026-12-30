// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { beforeEach, describe, expect, it } from 'vitest'
import { answer, beforeUnload, confirmLeave, leaveGuard, unsaved } from '../../src/unsaved.js'

const route = (path, query = {}) => ({ path, query })

describe('the unsaved changes guard', () => {
	beforeEach(() => {
		unsaved.dirty = false
		unsaved.asking = null
	})

	it('lets everything through without changes', async () => {
		expect(await leaveGuard(route('/p/b.md'), route('/p/a.md', { edit: null }))).toBe(true)
	})

	it('asks before leaving the editor, and keeps editing on "Keep editing"', async () => {
		unsaved.dirty = true
		const pending = leaveGuard(route('/p/a.md'), route('/p/a.md', { edit: null }))
		expect(unsaved.asking).toBeTypeOf('function')
		answer(false)
		expect(await pending).toBe(false)
		expect(unsaved.dirty).toBe(true)
	})

	it('leaves on "Discard changes"; the editor, going, clears the flag', async () => {
		unsaved.dirty = true
		const pending = confirmLeave()
		answer(true)
		expect(await pending).toBe(true)
		expect(unsaved.asking).toBeNull()
	})

	it('does not ask for a heading on the same page', () => {
		unsaved.dirty = true
		expect(leaveGuard(route('/p/a.md', { edit: null }), route('/p/a.md', { edit: null }))).toBe(true)
	})

	it('makes the browser ask when the tab is closed', () => {
		const event = new Event('beforeunload', { cancelable: true })
		beforeUnload(event)
		expect(event.defaultPrevented).toBe(false)
		unsaved.dirty = true
		beforeUnload(event)
		expect(event.defaultPrevented).toBe(true)
	})
})
