// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

// The properties panel (DESIGN.md: Properties): Obsidian's frontmatter shown above the page,
// edited by type, written back changing only what changed; the vault's recorded types; YAML
// that does not parse; Edit as YAML.
import { expect, test } from '@playwright/test'
import { api, login, setRoot, shot } from './helpers.js'

const view = (path) => `/index.php/apps/moondot/p/${path}`
const panel = (page) => page.locator('.properties')
const propertyRow = (page, key) => page.locator(`.properties__row[data-key="${key}"]`)
const content = async (page, path) => (await api(page, 'GET', `page?path=${encodeURIComponent(path)}`)).content

/** Opens a page and its editor by the Edit button (staying in the app). */
async function openEditor(page, path) {
	await page.goto(view(path))
	await page.locator('.page-view__edit').click()
	await expect(page.locator('.cm-content')).toBeVisible()
}

test.beforeEach(async ({ page }) => {
	await login(page)
	await setRoot(page)
	await page.goto('/index.php/apps/moondot/')
	await page.evaluate(() => localStorage.removeItem('moondot:properties'))
})

test('the view: values by type, tags start their search, the panel folds', async ({ page }) => {
	await page.goto(view('Projects/Garden/Plan.md'))
	await expect(panel(page)).toBeVisible()
	await expect(propertyRow(page, 'tags').locator('.property__chip')).toHaveText(['#garden', '#planning'])
	await expect(propertyRow(page, 'aliases').locator('.property__chip')).toHaveText(['Garden plan'])
	await expect(propertyRow(page, 'status')).toContainText('draft')
	await expect(propertyRow(page, 'priority')).toContainText('3')
	await expect(propertyRow(page, 'done').locator('input[type=checkbox]')).toBeDisabled()
	await expect(propertyRow(page, 'due')).toContainText('2027')
	await expect(propertyRow(page, 'due')).not.toContainText('2027-04-01')
	// The frontmatter is not in the rendered page.
	await expect(page.locator('.moondot-markdown')).not.toContainText('cssclasses')
	await shot(page, 'properties-view')

	await propertyRow(page, 'tags').getByRole('button', { name: '#garden' }).click()
	await expect(page.getByRole('searchbox', { name: 'Search…' })).toHaveValue('#garden')
	await expect(page.locator('.search-results__link').first()).toContainText('Plan.md')

	await page.getByRole('button', { name: 'Properties' }).first().click()
	await expect(propertyRow(page, 'tags')).toHaveCount(0)
	await page.reload()
	await expect(page.getByRole('button', { name: 'Properties' }).first()).toHaveAttribute('aria-expanded', 'false')
})

test('the vault\'s recorded types; what the fields cannot show stays YAML', async ({ page }) => {
	await page.goto(view('Projects/Vault/Typed.md'))
	// Recorded as text: not a date.
	await expect(propertyRow(page, 'when')).toContainText('2027-05-01')
	await expect(propertyRow(page, 'rating')).toContainText('4')
	// Recorded as a number, but text: read-only, as Obsidian shows a mismatch.
	await expect(propertyRow(page, 'count').locator('.property__yaml')).toHaveText('count: "seven"')
	await expect(propertyRow(page, 'nested').locator('.property__yaml')).toHaveText('nested:\n  a: 1')
})

test('editing: a field per type, only what changed is written', async ({ page }) => {
	const path = 'Projects/Editor/Properties.md'
	const before = await content(page, path)
	await openEditor(page, path)
	const save = page.locator('.page-editor__actions').getByRole('button', { name: 'Save' })
	await expect(save).toBeDisabled()
	// The editor holds the body alone.
	await expect(page.locator('.cm-content')).not.toContainText('First title')

	const status = propertyRow(page, 'status').getByRole('textbox', { name: 'status' })
	await status.fill('final')
	await expect(save).toBeEnabled()
	await status.fill('draft')
	await expect(save).toBeDisabled()
	await status.fill('final')

	const tags = propertyRow(page, 'tags').getByRole('textbox', { name: 'tags' })
	await tags.fill('three')
	await tags.press('Enter')
	await expect(propertyRow(page, 'tags').locator('.property__chip')).toHaveText(['#one', '#two', '#three'])

	await page.getByRole('button', { name: 'Menu of obsolete' }).click()
	await page.getByRole('menuitem', { name: 'Remove property' }).click()
	await expect(propertyRow(page, 'obsolete')).toHaveCount(0)

	await page.getByRole('button', { name: 'Add property' }).click()
	await page.getByRole('textbox', { name: 'Property name' }).fill('status')
	await expect(page.getByText('A property with this name exists.')).toBeVisible()
	await page.getByRole('textbox', { name: 'Property name' }).fill('pages')
	await page.getByRole('combobox', { name: 'Type' }).selectOption('number')
	await page.getByRole('button', { name: 'Add', exact: true }).click()
	await propertyRow(page, 'pages').getByRole('spinbutton', { name: 'pages' }).fill('12')
	await shot(page, 'properties-editor')

	await save.click()
	await expect(page.locator('.page-editor__status')).toHaveText('Saved')
	expect(await content(page, path)).toBe(before
		.replace('tags: [one, two]\n', 'tags:\n  - one\n  - two\n  - three\n')
		.replace('status: draft\nobsolete: true\n', 'status: final\npages: 12\n'))
	await expect(save).toBeDisabled()
})

test('a page without properties gets a frontmatter when one is added', async ({ page }) => {
	const path = 'Projects/Editor/Bare.md'
	const before = await content(page, path)
	await openEditor(page, path)
	await page.getByRole('button', { name: 'Add property' }).click()
	await page.getByRole('textbox', { name: 'Property name' }).fill('tags')
	await page.getByRole('combobox', { name: 'Type' }).selectOption('tags')
	await page.getByRole('textbox', { name: 'Property name' }).press('Enter')
	const tags = propertyRow(page, 'tags').getByRole('textbox', { name: 'tags' })
	await tags.fill('#new, other')
	await tags.press('Enter')
	await page.keyboard.press('Control+s')
	await expect(page.locator('.page-editor__status')).toHaveText('Saved')
	expect(await content(page, path)).toBe(`---\ntags:\n  - new\n  - other\n---\n${before}`)
})

test('YAML that does not parse: a warning, the whole page in the editor', async ({ page }) => {
	const path = 'Projects/Editor/Broken.md'
	await page.goto(view(path))
	await expect(panel(page).getByText(/The properties could not be read/)).toBeVisible()
	await page.locator('.page-view__edit').click()
	await expect(page.getByText('The frontmatter is shown in the editor as YAML.')).toBeVisible()
	await expect(page.locator('.cm-line').first()).toHaveText('---')
	await expect(page.locator('.cm-content')).toContainText('title: [unclosed')
})

test('Edit as YAML: the frontmatter in the editor, saved as typed', async ({ page }) => {
	const path = 'Projects/Editor/Yaml.md'
	await openEditor(page, path)
	await page.getByRole('button', { name: 'Properties menu' }).click()
	await page.getByRole('menuitem', { name: 'Edit as YAML' }).click()
	await expect(panel(page)).toHaveCount(0)
	await expect(page.locator('.cm-line').nth(1)).toHaveText('status: draft')
	await page.locator('.cm-line').nth(1).click()
	await page.keyboard.press('End')
	await page.keyboard.type(' # reviewed')
	await page.keyboard.press('Control+s')
	await expect(page.locator('.page-editor__status')).toHaveText('Saved')
	expect(await content(page, path)).toBe('---\nstatus: draft # reviewed\n---\n# Yaml\n\nEdited as YAML.\n')
})
