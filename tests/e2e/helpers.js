// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { expect } from '@playwright/test'

export const user = process.env.NC_USER ?? 'admin'
export const password = process.env.NC_PASSWORD ?? 'admin'

/** Signs in through Nextcloud's login page. @param {import('@playwright/test').Page} page */
export async function login(page) {
	await page.goto('/index.php/login')
	await page.fill('#user', user)
	await page.fill('#password', password)
	await page.click('button[type=submit]')
	await page.waitForURL(/\/apps\//)
}

/** Sets the Moondot folder through the API (as the app's picker does). */
export async function setRoot(page, root = '/Notebook') {
	const token = await page.evaluate(() => window.OC.requestToken)
	const response = await page.request.put('/index.php/apps/moondot/api/v1/settings', {
		headers: { requesttoken: token },
		data: { root },
	})
	expect(response.ok()).toBeTruthy()
}

/**
 * Calls the app's API as the signed-in user (with the page's CSRF token) and gives its JSON.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} method
 * @param {string} endpoint after /api/v1/
 * @param {object} [data]
 */
export async function api(page, method, endpoint, data = undefined) {
	const token = await page.evaluate(() => window.OC.requestToken)
	const response = await page.request.fetch(`/index.php/apps/moondot/api/v1/${endpoint}`, {
		method,
		headers: { requesttoken: token },
		data,
	})
	expect(response.ok(), `${method} ${endpoint}: ${response.status()}`).toBeTruthy()
	return response.json()
}

/** The tree's row of a name. */
export const row = (page, name) => page.locator('.tree-item__row', { hasText: name }).first()

/** A screenshot for the pull request and the docs (tests/e2e/screenshots/<name>.png). */
export async function shot(page, name) {
	await page.waitForTimeout(500)
	await page.screenshot({ path: `tests/e2e/screenshots/${name}.png` })
}
