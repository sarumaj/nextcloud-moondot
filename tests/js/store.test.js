// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it, vi } from 'vitest'

// The pages requests answer when the test says so.
const requests = []
vi.mock('../../src/api.js', () => ({
	api: {
		pages: () => new Promise((resolve) => requests.push(resolve)),
		setSettings: async ({ root }) => ({ root, rootName: root, layout: '' }),
		tree: async () => ({ entries: [] }),
	},
}))

const { changed, loadPages, setRoot, store, wikiIndex } = await import('../../src/store.js')

describe('the pages and images', () => {
	it('are asked for once at a time, kept, and asked again after a change', async () => {
		const first = loadPages()
		const second = loadPages()
		expect(requests).toHaveLength(1)
		requests[0]({ pages: ['b.md', 'a.md'], images: ['x.png'] })
		expect(await first).toEqual(['a.md', 'b.md'])
		expect(await second).toEqual(['a.md', 'b.md'])
		const index = wikiIndex()
		expect(index).toEqual({ pages: ['a.md', 'b.md'], images: ['x.png'] })
		expect(wikiIndex()).toBe(index)
		await loadPages()
		expect(requests).toHaveLength(1)

		// After a change the old ones serve until the new ones are there.
		await changed()
		expect(requests).toHaveLength(2)
		expect(wikiIndex()).toBe(index)
		requests[1]({ pages: ['a.md', 'c.md'], images: [] })
		expect(await loadPages()).toEqual(['a.md', 'c.md'])
		expect(wikiIndex()).not.toBe(index)
	})

	it('of a root that is gone are dropped', async () => {
		requests.length = 0
		store.pages = null
		const old = loadPages(true)
		await setRoot('/Other')
		expect(store.pages).toBeNull()
		const fresh = loadPages()
		requests[1]({ pages: ['new.md'], images: [] })
		requests[0]({ pages: ['old.md'], images: [] })
		await Promise.all([old, fresh])
		expect(store.pages).toEqual(['new.md'])
	})
})
