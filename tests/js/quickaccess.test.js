// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it, vi } from 'vitest'

// The API as the server answers: the recent pages and the favourites of the user. Requests
// wait in `pending` until the test answers them (in any order).
const server = { recent: [], favorites: [] }
const marked = []
const pending = []
const later = (answer) => new Promise((resolve) => pending.push(() => resolve(answer())))
vi.mock('../../src/api.js', async (original) => ({
	propertyFailure: (await original()).propertyFailure,
	api: {
		recent: () => later(() => ({ pages: [...server.recent] })),
		favorites: () => later(() => ({ entries: [...server.favorites] })),
		visit: (path) => {
			server.recent = [path, ...server.recent.filter((p) => p !== path)]
			const pages = [...server.recent]
			return later(() => ({ pages }))
		},
		setSettings: async ({ root }) => ({ root, rootName: root, layout: '' }),
		tree: async () => ({ entries: [] }),
	},
	setFavorite: async (root, path, favorite) => {
		marked.push([root, path, favorite])
		server.favorites = favorite ? [...server.favorites, { path, type: 'file' }] : server.favorites.filter((e) => e.path !== path)
	},
}))

const { propertyFailure } = await import('../../src/api.js')
const { isFavorite, loadQuickAccess, setFavorite, setRoot, store, visited } = await import('../../src/store.js')

/** Answers the requests on their way, the newest first when `reversed`. */
async function answer(reversed = false) {
	await Promise.resolve()
	const waiting = pending.splice(0)
	for (const resolve of reversed ? waiting.reverse() : waiting) {
		resolve()
		await Promise.resolve()
	}
	await new Promise((resolve) => setTimeout(resolve))
}

describe('recent pages and favourites', () => {
	it('are loaded together, and a visit puts the page first', async () => {
		server.recent = ['a.md']
		loadQuickAccess()
		await answer()
		expect(store.recent).toEqual(['a.md'])
		expect(store.favorites).toEqual([])
		visited('b.md')
		await answer()
		expect(store.recent).toEqual(['b.md', 'a.md'])
	})

	it('a visit answered before an older load keeps the newer list', async () => {
		loadQuickAccess()
		visited('c.md')
		// The load's answers come last.
		await answer(true)
		expect(store.recent).toEqual(['c.md', 'b.md', 'a.md'])
	})

	it('a favourite is set through WebDAV in the root, then the list asked for again', async () => {
		store.settings.root = '/Wiki'
		const setting = setFavorite('b.md', true)
		await vi.waitFor(() => expect(pending).toHaveLength(1))
		await answer()
		await setting
		expect(marked).toEqual([['/Wiki', 'b.md', true]])
		expect(isFavorite('b.md')).toBe(true)
		expect(isFavorite('a.md')).toBe(false)
	})

	it('another root drops the answers for the old one and loads its own', async () => {
		loadQuickAccess()
		const old = pending.splice(0)
		server.recent = ['other.md']
		server.favorites = []
		await setRoot('/Other')
		old.forEach((resolve) => resolve())
		await answer()
		expect(store.recent).toEqual(['other.md'])
		expect(store.favorites).toEqual([])
	})
})

describe('propertyFailure', () => {
	const multistatus = (status) => `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns"><d:response><d:href>/x</d:href><d:propstat><d:prop><oc:favorite/></d:prop><d:status>${status}</d:status></d:propstat></d:response></d:multistatus>`
	it('finds a property refused inside a 207', () => {
		expect(propertyFailure(multistatus('HTTP/1.1 200 OK'))).toBeNull()
		expect(propertyFailure(multistatus('HTTP/1.1 403 Forbidden'))).toBe('HTTP/1.1 403 Forbidden')
		expect(propertyFailure('')).toBeNull()
	})
})
