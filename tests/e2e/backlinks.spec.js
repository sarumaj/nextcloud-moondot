// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

// Backlinks: "Linked from" under a page, by the view's own rules for wikilinks and links.
import { expect, test } from '@playwright/test'
import { login, setRoot, shot } from './helpers.js'

const APP = '/index.php/apps/moondot/p/Projects/Backlinks'

test.beforeEach(async ({ page }) => {
	await login(page)
	await setRoot(page)
})

test('a page lists the pages linking to it, and counts a link written later', async ({ page }) => {
	await page.goto(`${APP}/Target.md`)
	const backlinks = page.locator('.page-backlinks')
	await expect(backlinks.getByRole('heading', { name: 'Linked from' })).toBeVisible()
	// Not Code.md (code only) nor Other/Elsewhere.md (its [[Target]] is the Target beside it).
	await expect(backlinks.locator('.page-backlinks__name')).toHaveText(['From link', 'From wikilink'])
	await expect(backlinks.locator('.page-backlinks__folder').first()).toHaveText('Projects/Backlinks/Sub')
	await backlinks.scrollIntoViewIfNeeded()
	await shot(page, 'backlinks')

	await backlinks.getByRole('link', { name: /From wikilink/ }).click()
	await expect(page).toHaveURL(/\/p\/Projects\/Backlinks\/From%20wikilink\.md$/)
	await expect(page.locator('.page-backlinks')).toHaveCount(0)

	// The other Target is linked from the page beside it only.
	await page.locator('.page-view .moondot-markdown').getByRole('link', { name: 'Target', exact: true }).click()
	await expect(page).toHaveURL(/\/p\/Projects\/Backlinks\/Target\.md$/)

	// Code.md gets a real link: counted the next time the page is shown.
	await page.goto(`${APP}/Code.md`)
	await page.locator('.page-view__edit').click()
	await page.locator('.cm-content').click()
	await page.keyboard.press('ControlOrMeta+End')
	await page.keyboard.type('\nNow [real](Target.md).\n')
	await page.keyboard.press('ControlOrMeta+s')
	await expect(page.locator('.page-editor__status')).toHaveText('Saved')
	await page.getByRole('button', { name: 'Cancel' }).click()
	await page.locator('.page-view .moondot-markdown').getByRole('link', { name: 'real' }).click()
	await expect(page).toHaveURL(/\/p\/Projects\/Backlinks\/Target\.md$/)
	await expect(page.locator('.page-backlinks .page-backlinks__name')).toHaveText(['From link', 'Code', 'From wikilink'])
})

test('the other page of the same name is linked from its neighbour only', async ({ page }) => {
	await page.goto(`${APP}/Other/Target.md`)
	await expect(page.locator('.page-backlinks .page-backlinks__name')).toHaveText(['Elsewhere'])
})
