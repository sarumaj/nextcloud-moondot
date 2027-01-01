// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

// The finish (DESIGN.md: Beyond parity 10 to 12, and phones): the keyboard shortcuts, printing,
// the translations, and the app on a phone.
import { expect, test } from '@playwright/test'
import { login, setRoot, shot, user } from './helpers.js'

const view = (path) => `/index.php/apps/moondot/p/${path}`
const box = (page) => page.locator('.search-box input')

/** Sets the signed-in user's language through Nextcloud's provisioning API. */
async function setLanguage(page, language) {
	const response = await page.request.put(`/ocs/v2.php/cloud/users/${user}`, {
		headers: { 'OCS-APIRequest': 'true', requesttoken: await page.evaluate(() => window.OC.requestToken) },
		form: { key: 'language', value: language },
	})
	expect(response.ok()).toBeTruthy()
}

test.beforeEach(async ({ page }) => {
	await login(page)
	await setRoot(page)
})

// The language test switches the admin's language: back to English even when it failed or
// timed out (its finally does not run then), or every later test reads another language.
test.afterEach(async ({ page }, info) => {
	if (info.title.startsWith('German')) {
		await setLanguage(page, 'en')
	}
})

test('shortcuts: / searches, e edits, Escape leaves the editor; none while typing', async ({ page }) => {
	await page.goto(view('Home.md'))
	await expect(page.locator('.page-view__edit')).toBeVisible()
	await page.keyboard.press('/')
	await expect(box(page)).toBeFocused()
	// Typing in the box is text, not a shortcut.
	await page.keyboard.type('e/')
	await expect(box(page)).toHaveValue('e/')
	await page.keyboard.press('Escape')
	await expect(box(page)).toHaveValue('')
	// With the navigation closed, / opens it first.
	await page.getByRole('button', { name: 'Close navigation' }).click()
	await page.locator('.page-view__title').click()
	await page.keyboard.press('/')
	await expect(box(page)).toBeFocused()

	await page.locator('.page-view__title').click()
	await page.keyboard.press('e')
	await expect(page).toHaveURL(/\?edit/)
	await expect(page.locator('.cm-content')).toBeFocused()
	// In the text, `e` and `/` are typed.
	await page.keyboard.press('Control+End')
	await page.keyboard.type('e/')
	await expect(page.locator('.cm-content')).toContainText('e/')
	// CodeMirror's completion takes an Escape while it is still asking (100 ms after a key).
	await page.waitForTimeout(300)
	// Escape: the unsaved question first; Discard leaves.
	await page.keyboard.press('Escape')
	await page.getByRole('button', { name: 'Discard changes' }).click()
	await expect(page).not.toHaveURL(/\?edit/)

	// Escape from the editor's toolbar (outside the text) leaves too.
	await page.locator('.page-view__edit').click()
	await expect(page.locator('.cm-content')).toBeVisible()
	await page.getByRole('button', { name: 'Layout' }).focus()
	await page.keyboard.press('Escape')
	await expect(page).not.toHaveURL(/\?edit/)
})

test('print: the page alone, over several sheets', async ({ page }) => {
	await page.goto(view('Home.md'))
	await expect(page.locator('.moondot-markdown')).toBeVisible()
	await page.emulateMedia({ media: 'print' })
	await expect(page.locator('#header')).toBeHidden()
	await expect(page.locator('.page-view__toolbar')).toBeHidden()
	await expect(page.locator('.tree-item__row').first()).toBeHidden()
	await expect(page.locator('.page-view__title')).toBeVisible()
	await shot(page, 'print')
	// The whole page is printed, not the part the frame shows.
	const height = await page.evaluate(() => document.scrollingElement.scrollHeight)
	const shown = await page.locator('.moondot-markdown').evaluate((element) => element.getBoundingClientRect().height)
	expect(height).toBeGreaterThanOrEqual(shown)
	const pdf = await page.pdf({ format: 'A4' })
	expect(pdf.length).toBeGreaterThan(1000)
	await page.emulateMedia({ media: 'screen' })
})

test('German (du and Sie) and Polish', async ({ page }) => {
	try {
		await setLanguage(page, 'de')
		await page.goto(view('Home.md'))
		await expect(page.locator('.page-view__edit')).toHaveText('Bearbeiten')
		await expect(page.getByRole('region', { name: 'Moondot-Ordner' }).getByRole('button', { name: 'Ordner wechseln' })).toBeVisible()
		await shot(page, 'german')
		const sayFormal = () => page.evaluate(() => window.t('moondot', 'You have unsaved changes. Do you want to discard them?'))
		expect(await sayFormal()).toBe('Du hast ungespeicherte Änderungen. Möchtest du sie verwerfen?')
		// Deutsch (Sie): the same texts, but Sie.
		await setLanguage(page, 'de_DE')
		await page.reload()
		await expect(page.locator('.page-view__edit')).toHaveText('Bearbeiten')
		expect(await sayFormal()).toBe('Sie haben ungespeicherte Änderungen. Möchten Sie sie verwerfen?')
		await setLanguage(page, 'pl')
		await page.reload()
		await expect(page.locator('.page-view__edit')).toHaveText('Edytuj')
		await expect(page.getByRole('region', { name: 'Folder Moondot' }).getByRole('button', { name: 'Zmień folder' })).toBeVisible()
	} finally {
		await setLanguage(page, 'en')
	}
})

test.describe('a phone', () => {
	test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

	test('the page, the editor and the search fit the width', async ({ page }) => {
		const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
		await page.goto(view('Projects/Garden/Plan.md'))
		await expect(page.locator('.page-view__title')).toBeVisible()
		expect(await fits()).toBe(true)
		await shot(page, 'phone-page')

		await page.locator('.page-view__edit').click()
		await expect(page.locator('.cm-content')).toBeVisible()
		expect(await fits()).toBe(true)
		// Save stays in the row of Cancel.
		const top = async (name) => (await page.getByRole('button', { name, exact: true }).boundingBox()).y
		expect(Math.abs(await top('Save') - await top('Cancel'))).toBeLessThan(4)
		await shot(page, 'phone-editor')
		await page.getByRole('button', { name: 'Cancel' }).click()

		await page.locator('.page-view__title').click()
		await page.keyboard.press('/')
		await expect(box(page)).toBeFocused()
		await page.keyboard.type('garden')
		await expect(page.locator('.search-results__link').first()).toBeVisible()
		expect(await fits()).toBe(true)
		await shot(page, 'phone-search')
		await page.locator('.search-results__link').first().click()
		await expect(page).toHaveURL(/Plan\.md$/)
	})
})
