// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest'
import { ancestors, basename, compareEntries, comparePaths, isPage, pageTitle, parent, relative, resolve } from '../../src/paths.js'

describe('paths', () => {
	it('splits', () => {
		expect(parent('a/b/c.md')).toBe('a/b')
		expect(parent('c.md')).toBe('')
		expect(basename('a/b/c.md')).toBe('c.md')
		expect(ancestors('a/b/c.md')).toEqual(['a', 'a/b'])
		expect(pageTitle('Recipes.md')).toBe('Recipes')
		expect(isPage('x.MARKDOWN')).toBe(true)
		expect(isPage('x.txt')).toBe(false)
	})

	it('resolves links from the page\'s folder, never above the root', () => {
		expect(resolve('Projects/Garden/Plan.md', '../../Home.md')).toBe('Home.md')
		expect(resolve('Projects/Garden/Plan.md', 'img/a.png')).toBe('Projects/Garden/img/a.png')
		expect(resolve('Projects/Garden/Plan.md', '/assets/logo.svg')).toBe('assets/logo.svg')
		expect(resolve('Home.md', '../Outside.md')).toBeNull()
		expect(resolve('Home.md', './Notes//Recipes.md')).toBe('Notes/Recipes.md')
	})

	it('makes relative links', () => {
		expect(relative('Notes/Recipes.md', 'Projects/Garden/Plan.md')).toBe('../Projects/Garden/Plan.md')
		expect(relative('Projects/Garden/Plan.md', 'Projects/Other.md')).toBe('../Other.md')
		expect(relative('', 'Notes/Recipes.md')).toBe('Notes/Recipes.md')
		expect(relative('Home.md', 'Home.md')).toBe('Home.md')
	})

	it('orders folders first, numbers by value, case ignored', () => {
		const names = [
			{ name: 'page 10.md', type: 'file' },
			{ name: 'Zeta', type: 'folder' },
			{ name: 'page 9.md', type: 'file' },
			{ name: 'alpha', type: 'folder' },
			{ name: 'Apple.md', type: 'file' },
		].sort(compareEntries).map((e) => e.name)
		expect(names).toEqual(['alpha', 'Zeta', 'Apple.md', 'page 9.md', 'page 10.md'])
	})

	it('orders pages as the tree shows them', () => {
		const pages = ['Home.md', 'Notes/Recipes.md', 'Projects/Garden/Plan.md', 'A.md', 'Projects/Z.md', 'Notes/Sub/Deep.md']
		expect(pages.sort(comparePaths)).toEqual(['Notes/Sub/Deep.md', 'Notes/Recipes.md', 'Projects/Garden/Plan.md', 'Projects/Z.md', 'A.md', 'Home.md'])
	})
})
