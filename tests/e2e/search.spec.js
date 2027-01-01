// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

// The search (docs/parity.md: S): names, tags (`#tag`), aliases and contents, the match marked,
// a result opened, the recent searches, the keyboard.
import { expect, test } from '@playwright/test'
import { login, row, setRoot, shot } from './helpers.js'

const box = (page) => page.getByRole('searchbox', { name: 'Search…' })
const results = (page) => page.locator('.search-results__link')

test.beforeEach(async ({ page }) => {
	await login(page)
	await setRoot(page)
	await page.goto('/index.php/apps/moondot/')
	await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('moondot:recent-searches')).forEach((k) => localStorage.removeItem(k)))
	await page.reload()
	await expect(row(page, 'Home.md')).toBeVisible()
})

test('contents: the snippet with the match marked; a result opens and clears the search', async ({ page }) => {
	await box(page).fill('flour')
	await expect(results(page).first()).toContainText('Recipes.md')
	const first = results(page).first()
	await expect(first.locator('.search-results__folder')).toHaveText('Notes')
	await expect(first.locator('.search-results__snippet mark')).toHaveText('Flour')
	await expect(first.locator('.search-results__kind')).toHaveText('Content')
	// The tree is not shown meanwhile.
	await expect(page.locator('.wiki-tree')).toHaveCount(0)
	await shot(page, 'search-content')
	await first.click()
	await expect(page).toHaveURL(/\/p\/Notes\/Recipes\.md$/)
	await expect(box(page)).toHaveValue('')
	await expect(row(page, 'Recipes.md')).toBeVisible()
})

test('names first, tags with #, aliases', async ({ page }) => {
	await box(page).fill('plan')
	await expect(results(page).first()).toContainText('Plan.md')
	await expect(results(page).first().locator('.search-results__name mark')).toHaveText('Plan')
	await expect(results(page).first().locator('.search-results__folder')).toHaveText('Projects/Garden')

	await box(page).fill('#food')
	await expect(results(page)).toHaveCount(1)
	await expect(results(page).first().locator('.search-results__kind')).toHaveText('Tag')
	await expect(results(page).first().locator('.search-results__tag--match')).toHaveText('#food')
	await shot(page, 'search-tag')

	// `#` matches whole tags (and their nested tags): "#plan" is not "planning".
	await box(page).fill('#plan')
	await expect(page.locator('.search-results__note')).toHaveText('No results found.')
	await box(page).fill('#planning')
	await expect(results(page)).toContainText(['Plan.md'])
	await box(page).fill('Garden plan')
	await expect(results(page).first()).toContainText('Plan.md')
	await expect(results(page).first().locator('.search-results__kind')).toHaveText('Alias')

	await box(page).fill('#nothing-like-this')
	await expect(page.locator('.search-results__note')).toHaveText('No results found.')
})

test('recent searches: only opened ones, removed one by one or all', async ({ page }) => {
	await box(page).fill('flour')
	await results(page).first().click()
	await box(page).fill('garden')
	await expect(results(page).first()).toBeVisible()
	await box(page).press('Escape')
	await expect(box(page)).toHaveValue('')

	await box(page).focus()
	const recent = page.locator('.recent-searches__query')
	// "garden" was searched but nothing opened: not remembered.
	await expect(recent).toHaveText(['flour'])
	await shot(page, 'search-recent')
	await recent.first().click()
	await expect(box(page)).toHaveValue('flour')
	await expect(results(page).first()).toContainText('Recipes.md')

	await box(page).fill('')
	await box(page).focus()
	await page.getByRole('button', { name: 'Remove flour' }).click()
	await expect(page.locator('.recent-searches')).toContainText('No recent searches.')
})

test('the keyboard: Arrow down to the results, Escape back, Enter opens', async ({ page }) => {
	await box(page).fill('pancakes')
	await expect(results(page).first()).toBeVisible()
	await box(page).press('ArrowDown')
	await expect(results(page).first()).toBeFocused()
	await page.keyboard.press('Escape')
	await expect(box(page)).toBeFocused()
	await expect(box(page)).toHaveValue('')

	await box(page).fill('pancakes')
	await expect(results(page).first()).toBeVisible()
	await box(page).press('ArrowDown')
	await page.keyboard.press('Enter')
	await expect(page).toHaveURL(/\/p\/Notes\/Recipes\.md$/)
})

test('a result left unopened by the editor\'s question keeps the search', async ({ page }) => {
	await page.goto('/index.php/apps/moondot/p/Home.md?edit')
	await page.locator('.cm-content').click()
	await page.keyboard.type('Unsaved. ')
	await box(page).fill('flour')
	await results(page).first().click()
	const dialog = page.getByRole('dialog', { name: 'Unsaved changes' })
	await dialog.getByRole('button', { name: 'Keep editing' }).click()
	await expect(page).toHaveURL(/Home\.md\?edit$/)
	await expect(box(page)).toHaveValue('flour')
	await page.locator('.cm-content').click()
	await page.keyboard.press('Control+z')
})

test("Nextcloud's unified search finds the wiki's pages and opens them in the app", async ({ page }) => {
	const response = await page.request.get('/ocs/v2.php/search/providers/moondot/search?term=garden&format=json', {
		headers: { 'OCS-APIRequest': 'true' },
	})
	expect(response.ok()).toBeTruthy()
	const { ocs } = await response.json()
	expect(ocs.data.name).toBe('Moondot pages')
	const plan = ocs.data.entries.find((entry) => entry.title === 'Plan')
	expect(plan.resourceUrl).toMatch(/\/apps\/moondot\/p\/Projects\/Garden\/Plan\.md$/)
	// The header's search lists them too; a result opens the page. Nextcloud 33 and later have
	// a combobox in the header with a listbox per provider; 32 a button opening a dialog with a
	// text field and a list per provider.
	const combobox = page.getByRole('combobox', { name: 'Apps, files, messages, and more' })
	const opener = page.getByRole('button', { name: 'Unified search' })
	await expect(combobox.or(opener).first()).toBeVisible()
	if (await combobox.isVisible()) {
		await combobox.click()
	} else {
		await opener.click()
		await expect(page.getByRole('dialog', { name: 'Unified search' }).getByRole('textbox')).toBeFocused()
	}
	await page.keyboard.type('garden')
	const wiki = page.getByRole('listbox', { name: 'Moondot pages' }).or(page.getByRole('list', { name: 'Moondot pages' }))
	const entry = wiki.getByRole('link', { name: /^Plan/ })
	await expect(entry).toBeVisible({ timeout: 15000 })
	// A content match reads as text, not as Markdown.
	await expect(wiki.getByRole('link', { name: /^Home/ })).toContainText('Welcome to the notebook. See Garden plan and Recipes.')
	await shot(page, 'unified-search')
	await entry.click()
	await expect(page).toHaveURL(/\/p\/Projects\/Garden\/Plan\.md$/)
	await expect(page.locator('.page-view__title')).toHaveText('Plan')
})
