// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest'
import { menuActions } from '../../src/files/menu.js'
import { isWithin, markdownLink, movedPath, moveProblem, nameProblem, pageFileName, renamedName, renameStart, uploadPlan, validPath } from '../../src/files/names.js'

const all = { update: true, create: true, delete: true }

describe('names', () => {
	it('refuse only what cannot be a name', () => {
		expect(nameProblem('')).toBe('empty')
		expect(nameProblem('   ')).toBe('empty')
		expect(nameProblem('..')).toBe('dots')
		expect(nameProblem('a/b')).toBe('slash')
		expect(nameProblem('a\\b')).toBe('slash')
		expect(nameProblem('a\u0001')).toBe('control')
		expect(nameProblem('v1..2.md')).toBe('')
		expect(nameProblem('.hidden')).toBe('')
	})

	it('give new pages .md', () => {
		expect(pageFileName(' Notes ')).toBe('Notes.md')
		expect(pageFileName('Notes.md')).toBe('Notes.md')
		expect(pageFileName('Old.markdown')).toBe('Old.markdown')
		expect(pageFileName('v1.2')).toBe('v1.2.md')
	})

	it('keep a page\'s extension on rename', () => {
		const page = { type: 'file', name: 'Plan.md' }
		expect(renamedName(page, 'Garden')).toBe('Garden.md')
		expect(renamedName(page, 'Garden.md')).toBe('Garden.md')
		expect(renamedName({ type: 'file', name: 'Old.MARKDOWN' }, 'New')).toBe('New.MARKDOWN')
		expect(renamedName({ type: 'file', name: 'a.txt' }, 'b')).toBe('b')
		expect(renamedName({ type: 'folder', name: 'x.md' }, 'y')).toBe('y')
	})

	it('select the name without its extension to rename', () => {
		expect(renameStart({ type: 'file', name: 'Plan.md' })).toEqual({ value: 'Plan.md', end: 4 })
		expect(renameStart({ type: 'folder', name: 'v1.2' })).toEqual({ value: 'v1.2', end: 4 })
		expect(renameStart({ type: 'file', name: '.hidden' })).toEqual({ value: '.hidden', end: 7 })
	})
})

describe('moving', () => {
	it('refuses a folder into itself and where it is already', () => {
		expect(moveProblem('A', 'A')).toBe('self')
		expect(moveProblem('A', 'A/B')).toBe('self')
		expect(moveProblem('A/x.md', 'A')).toBe('same')
		expect(moveProblem('A/B', '')).toBe('')
		expect(moveProblem('AB', 'A')).toBe('')
		expect(moveProblem('x.md', '')).toBe('same')
	})

	it('takes paths inside along', () => {
		expect(movedPath('A/B/c.md', 'A', 'Z')).toBe('Z/B/c.md')
		expect(movedPath('A', 'A', 'Z/A')).toBe('Z/A')
		expect(movedPath('AB/c.md', 'A', 'Z')).toBe('AB/c.md')
		expect(isWithin('A/b', 'A')).toBe(true)
		expect(isWithin('AB', 'A')).toBe(false)
		expect(isWithin('', 'A')).toBe(false)
	})
})

describe('links and uploads', () => {
	it('copy a Markdown link relative to the page shown', () => {
		expect(markdownLink('Projects/Garden/Plan.md', 'Notes/Recipes.md')).toBe('[Plan](../Projects/Garden/Plan.md)')
		expect(markdownLink('Notes/My [old] page.md', '')).toBe('[My old page](Notes/My%20%5Bold%5D%20page.md)')
	})

	it('plan a folder\'s upload: its folders first, then the files', () => {
		const plan = uploadPlan('Notes', [
			{ name: 'a.md', relativePath: 'Trip/Day 1/a.md' },
			{ name: 'b.png', relativePath: 'Trip/b.png' },
			{ name: 'c.txt', relativePath: '' },
		])
		expect(plan.folders).toEqual(['Notes/Trip', 'Notes/Trip/Day 1'])
		expect(plan.files.map((f) => f.path)).toEqual(['Notes/Trip/Day 1/a.md', 'Notes/Trip/b.png', 'Notes/c.txt'])
		expect(plan.refused).toEqual([])
		expect(uploadPlan('', [{ name: 'x.md' }]).files[0].path).toBe('x.md')
	})

	it('refuse paths that would leave the folder, and a folder that is not a wiki path', () => {
		const plan = uploadPlan('Notes', [
			{ name: 'd.txt', relativePath: '../d.txt' },
			{ name: 'e.txt', relativePath: 'a//e.txt' },
			{ name: 'f.txt', relativePath: './f.txt' },
			{ name: 'g.txt', relativePath: 'ok/g.txt' },
		])
		expect(plan.refused).toEqual(['../d.txt', 'a//e.txt', './f.txt'])
		expect(plan.files.map((f) => f.path)).toEqual(['Notes/ok/g.txt'])
		expect(uploadPlan('Notes/..', [{ name: 'x.md' }]).files).toEqual([])
		expect(validPath('')).toBe(true)
		expect(validPath('A/b c.md')).toBe(true)
		expect(validPath('A/../b')).toBe(false)
		expect(validPath('/A')).toBe(false)
	})
})

describe('the menu', () => {
	it('of a folder, a page and another file, as Markdown Wiki\'s', () => {
		expect(menuActions({ type: 'folder', name: 'A', permissions: all })).toEqual([
			'open',
			'favorite',
			null,
			'newPage',
			'newFolder',
			'uploadFile',
			'uploadFolder',
			null,
			'rename',
			'copyPath',
			'move',
			'duplicate',
			'download',
			null,
			'properties',
			'delete',
		])
		expect(menuActions({ type: 'file', name: 'a.md', permissions: all })).toEqual([
			'open',
			'edit',
			'favorite',
			null,
			'rename',
			'copyPath',
			'copyLink',
			'move',
			'duplicate',
			'download',
			null,
			'properties',
			'delete',
		])
		expect(menuActions({ type: 'file', name: 'a.pdf', permissions: all })).toEqual([
			'open',
			'favorite',
			null,
			'rename',
			'copyPath',
			'move',
			'duplicate',
			'download',
			null,
			'properties',
			'delete',
		])
	})

	it('without what a read-only share does not allow', () => {
		expect(menuActions({ type: 'folder', name: 'A', permissions: { update: false, create: false, delete: false } })).toEqual([
			'open',
			'favorite',
			null,
			'copyPath',
			'duplicate',
			'download',
			null,
			'properties',
		])
		expect(menuActions({ type: 'file', name: 'a.md', permissions: {} })).not.toContain('edit')
	})
})
