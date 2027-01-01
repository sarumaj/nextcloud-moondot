// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

// Recent pages and favourites (Nextcloud's own, shared with Files) in the navigation.
import { expect, test } from '@playwright/test'
import { api, login, row, setRoot, shot, user } from './helpers.js'

const APP = '/index.php/apps/moondot/p'

test.beforeEach(async ({ page }) => {
	await login(page)
	await setRoot(page)
})

/** Whether Files has the file as a favourite (WebDAV's oc:favorite, as Files reads it). */
async function favoriteInFiles(page, path) {
	const token = await page.evaluate(() => window.OC.requestToken)
	const response = await page.request.fetch(`/remote.php/dav/files/${user}/Notebook/${path}`, {
		method: 'PROPFIND',
		headers: { Depth: '0', 'Content-Type': 'application/xml', requesttoken: token },
		data: '<?xml version="1.0"?><d:propfind xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns"><d:prop><oc:favorite/></d:prop></d:propfind>',
	})
	expect(response.status(), 'PROPFIND').toBe(207)
	return /<oc:favorite>1<\/oc:favorite>/.test(await response.text())
}

test('recent pages, newest first, and favourites by the star and the menu', async ({ page }) => {
	await page.goto(`${APP}/Home.md`)
	await expect(page.locator('.page-view__title')).toHaveText('Home')
	await page.locator('.page-view .moondot-markdown').getByRole('link', { name: 'Recipes' }).first().click()
	await expect(page).toHaveURL(/\/p\/Notes\/Recipes\.md$/)

	const recent = page.locator('.quick-access__section--recent')
	// Folded at first: the tree stays where it was.
	await expect(recent.locator('.quick-access__list')).toBeHidden()
	await recent.getByRole('button', { name: 'Recent pages' }).click()
	// The other tests' pages come after these (the same user).
	await expect(recent.locator('.quick-access__name').nth(0)).toHaveText('Recipes')
	await expect(recent.locator('.quick-access__name').nth(1)).toHaveText('Home')
	await expect(recent.locator('.quick-access__item--active')).toHaveText(/Recipes/)

	// The star: Nextcloud's favourite, the same as Files' star.
	const star = page.locator('.page-view__favorite')
	await expect(star).toHaveAttribute('aria-pressed', 'false')
	await star.click()
	await expect(star).toHaveAttribute('aria-pressed', 'true')
	await expect(star).toHaveAccessibleName('Favourite')
	await expect(star).toHaveAttribute('title', 'Remove from favourites')
	const favorites = page.locator('.quick-access__section--favorites')
	await expect(favorites.locator('.quick-access__name')).toHaveText(['Recipes'])
	expect(await favoriteInFiles(page, 'Notes/Recipes.md')).toBe(true)

	// A folder by the tree's menu; folders come first.
	await row(page, 'Projects').click({ button: 'right' })
	await page.getByRole('menuitem', { name: 'Add to favourites', exact: true }).click()
	await expect(favorites.locator('.quick-access__name')).toHaveText(['Projects', 'Recipes'])
	await shot(page, 'quick-access')

	await favorites.getByRole('link', { name: /Projects/ }).click()
	await expect(page).toHaveURL(/\/p\/Projects\/$/)
	await row(page, 'Projects').click({ button: 'right' })
	await page.getByRole('menuitem', { name: 'Remove from favourites', exact: true }).click()
	await expect(favorites.locator('.quick-access__name')).toHaveText(['Recipes'])

	// Taken back by the star: gone in the wiki's list and in Files.
	await page.goto(`${APP}/Notes/Recipes.md`)
	await page.locator('.page-view__favorite').click()
	await expect(page.locator('.page-view__favorite')).toHaveAttribute('aria-pressed', 'false')
	await expect(page.locator('.quick-access__section--favorites')).toHaveCount(0)
	expect(await favoriteInFiles(page, 'Notes/Recipes.md')).toBe(false)
	expect((await api(page, 'GET', 'favorites')).entries).toEqual([])
})
