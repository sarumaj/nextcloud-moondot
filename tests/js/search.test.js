// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const calls = []
vi.mock('../../src/api.js', () => ({
	api: {
		search: (q, signal) => new Promise((resolve, reject) => {
			calls.push({ q, resolve, signal })
			// A real request may still answer after it was aborted: rejected only on demand.
			calls.at(-1).reject = () => reject(Object.assign(new Error('canceled'), { name: 'CanceledError' }))
		}),
	},
}))

const { addRecent, clearSearch, DELAY, folderOf, forget, markParts, remember, search, setQuery } = await import('../../src/search.js')

describe('the search', () => {
	beforeEach(() => {
		vi.useFakeTimers()
		calls.length = 0
		clearSearch()
	})
	afterEach(() => vi.useRealTimers())

	it('asks once typing pauses, and not for an empty box', async () => {
		setQuery('pan')
		setQuery('panc')
		vi.advanceTimersByTime(DELAY - 1)
		expect(calls).toHaveLength(0)
		vi.advanceTimersByTime(1)
		expect(calls.map((c) => c.q)).toEqual(['panc'])
		calls[0].resolve({ results: [{ path: 'a.md', name: 'a.md', match: 'content' }], truncated: false })
		await vi.runAllTimersAsync()
		expect(search.results).toHaveLength(1)
		expect(search.resultsOf).toBe('panc')
		setQuery('  ')
		expect(search.results).toEqual([])
		vi.advanceTimersByTime(DELAY)
		expect(calls).toHaveLength(1)
	})

	it('drops an older answer that comes after a newer question', async () => {
		setQuery('a', true)
		vi.advanceTimersByTime(0)
		setQuery('ab', true)
		vi.advanceTimersByTime(0)
		expect(calls[0].signal.aborted).toBe(true)
		calls[1].resolve({ results: [{ path: 'ab.md' }] })
		calls[0].resolve({ results: [{ path: 'a.md' }] })
		await vi.runAllTimersAsync()
		expect(search.results.map((r) => r.path)).toEqual(['ab.md'])
		expect(search.error).toBe('')
	})
})

describe('recent searches', () => {
	it('keep ten, the newest first, each once', () => {
		let list = []
		for (let i = 0; i < 12; i++) {
			list = addRecent(list, `q${i}`)
		}
		expect(list).toHaveLength(10)
		expect(list[0]).toBe('q11')
		expect(addRecent(['Pancakes', 'x'], ' pancakes ')).toEqual(['pancakes', 'x'])
		expect(addRecent(['x'], '  ')).toEqual(['x'])
	})

	it('are kept in the browser', () => {
		remember('garden')
		expect(JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith('moondot:recent-searches:'))))[0]).toBe('garden')
		forget('garden')
		expect(search.recent).not.toContain('garden')
	})
})

describe('showing results', () => {
	it('gives the root\'s folder as "."', () => {
		expect(folderOf('Home.md')).toBe('.')
		expect(folderOf('Notes/Recipes.md')).toBe('Notes')
	})

	it('marks the first match, case ignored, a tag without its #', () => {
		expect(markParts('Garden plan.md', 'PLAN')).toEqual([
			{ text: 'Garden ', mark: false },
			{ text: 'plan', mark: true },
			{ text: '.md', mark: false },
		])
		expect(markParts('food', '#foo')).toEqual([{ text: 'foo', mark: true }, { text: 'd', mark: false }])
		expect(markParts('abc', 'x')).toEqual([{ text: 'abc', mark: false }])
		expect(markParts('İstanbul', 'stan')).toEqual([{ text: 'İstanbul', mark: false }])
	})
})

describe('what is current', () => {
	it('a tag matched: whole tags for #, else a part of one', async () => {
		const { tagMatches } = await import('../../src/search.js')
		expect(tagMatches('plan', '#plan')).toBe(true)
		expect(tagMatches('plan/spring', '#Plan')).toBe(true)
		expect(tagMatches('planning', '#plan')).toBe(false)
		expect(tagMatches('planning', 'plan')).toBe(true)
	})

	it('an answer on its way when the box is cleared is dropped', async () => {
		vi.useFakeTimers()
		calls.length = 0
		setQuery('late', true)
		vi.advanceTimersByTime(0)
		clearSearch()
		calls[0].resolve({ results: [{ path: 'late.md' }] })
		await vi.runAllTimersAsync()
		expect(search.results).toEqual([])
		vi.useRealTimers()
	})
})
