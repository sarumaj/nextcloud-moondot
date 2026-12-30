// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

// Obsidian's wikilinks: found by name, headings, embedded images, new pages, completion.
import { expect, test } from '@playwright/test'
import { login, row, setRoot, shot } from './helpers.js'

const PAGE = '/index.php/apps/moondot/p/Projects/Markdown/Wikilinks.md'

test.beforeEach(async ({ page }) => {
	await login(page)
	await setRoot(page)
})

test('wikilinks go to pages and headings found by name; images are embedded', async ({ page }) => {
	await page.goto(PAGE)
	const article = page.locator('.page-view .moondot-markdown')
	const logo = article.locator('img.moondot-embed')
	await logo.scrollIntoViewIfNeeded()
	await expect.poll(() => logo.evaluate((img) => img.complete && img.naturalWidth)).toBeGreaterThan(0)
	await expect(logo).toHaveAttribute('width', '64')
	await expect(article.locator('a.moondot-wikilink--new')).toHaveText('Seedlings to buy')
	await shot(page, 'wikilinks')

	await article.getByRole('link', { name: 'Pictures' }).click()
	await expect(page).toHaveURL(/#pictures$/)
	await article.getByRole('link', { name: 'recipes' }).click()
	await expect(page).toHaveURL(/\/p\/Notes\/Recipes\.md$/)
	await page.goBack()
	await article.getByRole('link', { name: 'Summer outside' }).click()
	await expect(page).toHaveURL(/\/p\/Projects\/Garden\/Plan\.md#summer$/)
	await expect(page.locator('#summer')).toBeInViewport()
})

test('a wikilink to no page creates it', async ({ page }) => {
	await page.goto(PAGE)
	await page.locator('.page-view .moondot-markdown a.moondot-wikilink--new').click()
	const dialog = page.getByRole('dialog', { name: 'New Markdown file' })
	await expect(dialog.getByLabel('File name')).toHaveValue('Seedlings to buy')
	await dialog.getByRole('button', { name: 'Create' }).click()
	await expect(page).toHaveURL(/\/p\/Projects\/Markdown\/Seedlings%20to%20buy\.md\?edit$/)
	await expect(row(page, 'Seedlings to buy.md')).toBeVisible()
	await page.locator('.cm-content').click()
	await page.keyboard.type('Back to [[Wikil')
	const options = page.locator('.cm-tooltip-autocomplete li')
	await expect(options.first()).toContainText('Wikilinks')
	await shot(page, 'wikilinks-autocomplete')
	// CodeMirror takes Enter for a completion only a moment after it opened.
	await page.waitForTimeout(300)
	await page.keyboard.press('Enter')
	await page.keyboard.type('#Pic')
	await expect(options.first()).toContainText('Pictures')
	await page.waitForTimeout(300)
	await page.keyboard.press('Enter')
	await expect(page.locator('.cm-line', { hasText: 'Back to [[Wikilinks#Pictures]]' })).toBeVisible()
	// The page it links from: the link is no longer new.
	await page.keyboard.press('ControlOrMeta+s')
	await expect(page.locator('.page-editor__status')).toHaveText('Saved')
	await page.getByRole('button', { name: 'Cancel' }).click()
	await page.goto(PAGE)
	await expect(page.locator('.page-view .moondot-markdown a', { hasText: 'Seedlings to buy' })).not.toHaveClass(/moondot-wikilink--new/)
})
