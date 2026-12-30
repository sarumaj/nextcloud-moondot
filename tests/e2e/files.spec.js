// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

// Creating and managing files (docs/parity.md: M): the create menu and its dialog, the rows'
// menus, rename, move, duplicate, delete, properties, downloads, uploads and drag and drop.
// Each test works on files of its own (fixtures: Projects/Manage).
import { expect, test } from '@playwright/test'
import { api, login, row, setRoot, shot } from './helpers.js'

const DIR = 'Projects/Manage'

/** Opens the tree down to Projects/Manage. */
async function openManage(page) {
	await page.goto(`/index.php/apps/moondot/p/${DIR}/`)
	await expect(row(page, 'Shown.md')).toBeVisible()
}

/** A row's menu by a right click, then one of its actions. */
async function menu(page, name, action) {
	await row(page, name).click({ button: 'right' })
	await page.getByRole('menuitem', { name: action, exact: true }).click()
}

/** Nextcloud's toast with a text. */
const toast = (page, text) => page.getByText(text).first()

/** Whether a wiki path exists, through the API. */
async function exists(page, path) {
	const folder = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''
	const { entries } = await api(page, 'GET', `tree?path=${encodeURIComponent(folder)}&all=1`)
	return entries.some((entry) => entry.path === path)
}

test.beforeEach(async ({ page }) => {
	await login(page)
	await setRoot(page)
})

test('the create menu: a new page in a chosen folder opens in the editor', async ({ page }) => {
	await page.goto('/index.php/apps/moondot/')
	await page.getByRole('button', { name: 'Create' }).click()
	await page.getByRole('menuitem', { name: 'New Markdown file' }).click()
	const dialog = page.getByRole('dialog', { name: 'New Markdown file' })
	await dialog.getByLabel('File name').fill('Fresh page')
	await dialog.locator('.folder-chooser__name', { hasText: 'Notes' }).click()
	await shot(page, 'files-create')
	await dialog.getByRole('button', { name: 'Create' }).click()
	await expect(page).toHaveURL(/\/p\/Notes\/Fresh%20page\.md\?edit$/)
	await expect(page.locator('.cm-content')).toBeVisible()
	await expect(row(page, 'Fresh page.md')).toBeVisible()

	// A name that is taken: the server's message, nothing overwritten.
	await page.getByRole('button', { name: 'Cancel' }).click()
	await page.getByRole('button', { name: 'Create' }).click()
	await page.getByRole('menuitem', { name: 'New Markdown file' }).click()
	await dialog.getByLabel('File name').fill('Fresh page.md')
	await dialog.locator('.folder-chooser__name', { hasText: 'Notes' }).click()
	await dialog.getByRole('button', { name: 'Create' }).click()
	await expect(toast(page, 'already exists')).toBeVisible()
})

test('a new folder opens in the tree and the folder view', async ({ page }) => {
	await openManage(page)
	await menu(page, 'Target', 'New folder')
	const dialog = page.getByRole('dialog', { name: 'New folder' })
	await dialog.getByLabel('Folder name').fill('Sub')
	await expect(dialog.locator('.folder-chooser__row--chosen')).toContainText('Target')
	await dialog.getByLabel('Folder name').press('Enter')
	await expect(page).toHaveURL(/\/p\/Projects\/Manage\/Target\/Sub\/$/)
	await expect(page.locator('.folder-view__title')).toHaveText('Sub')
	await expect(row(page, 'Sub')).toBeVisible()
})

test('rename keeps .md, and the page shown follows', async ({ page }) => {
	await page.goto(`/index.php/apps/moondot/p/${DIR}/Rename%20me.md`)
	await menu(page, 'Rename me.md', 'Rename')
	const field = page.getByRole('dialog', { name: 'Rename' }).getByLabel('New name')
	await expect(field).toHaveValue('Rename me.md')
	// The name without .md is selected: typing replaces it.
	await page.keyboard.type('Renamed')
	await shot(page, 'files-rename')
	await field.press('Enter')
	await expect(row(page, 'Renamed.md')).toBeVisible()
	await expect(page).toHaveURL(/\/p\/Projects\/Manage\/Renamed\.md$/)
	await expect(page.locator('.page-view__title')).toHaveText('Renamed')
})

test('move: a folder tree, a folder not into itself', async ({ page }) => {
	await openManage(page)
	await menu(page, 'Folder A', 'Move')
	const dialog = page.getByRole('dialog', { name: 'Move' })
	// The folders down to where it is are open from the start.
	await expect(dialog.locator('.folder-chooser__row', { hasText: 'Folder A' })).toHaveAttribute('aria-disabled', 'true')
	await expect(dialog.getByRole('button', { name: 'Move' })).toBeDisabled()
	await dialog.locator('.folder-chooser__name', { hasText: 'Target' }).click()
	await shot(page, 'files-move')
	await dialog.getByRole('button', { name: 'Move' }).click()
	await expect(toast(page, 'Moved "Folder A" to "Target".')).toBeVisible()
	expect(await exists(page, `${DIR}/Target/Folder A/Inner.md`)).toBe(true)

	await menu(page, 'Move me.md', 'Move')
	await dialog.locator('.folder-chooser__name', { hasText: 'Target' }).click()
	await dialog.getByRole('button', { name: 'Move' }).click()
	await expect(toast(page, 'Moved "Move me.md" to "Target".')).toBeVisible()
	expect(await exists(page, `${DIR}/Target/Move me.md`)).toBe(true)
})

test('duplicate, properties, copy path, download', async ({ page }) => {
	await openManage(page)
	await menu(page, 'Copy me.md', 'Duplicate')
	await expect(toast(page, 'Duplicated as "Copy me (copy).md".')).toBeVisible()
	await expect(row(page, 'Copy me (copy).md')).toBeVisible()

	await menu(page, 'Target', 'Properties')
	const properties = page.getByRole('dialog', { name: 'Properties' })
	await expect(properties).toContainText(`${DIR}/Target`)
	await expect(properties.locator('dt', { hasText: 'Files' })).toBeVisible()
	await shot(page, 'files-properties')
	// The dialog's own button, not its ×.
	await properties.getByRole('button', { name: 'Close' }).first().click()

	// No clipboard over plain HTTP: the path is offered to copy by hand.
	const prompted = new Promise((resolve) => page.once('dialog', (d) => {
		resolve(d.defaultValue())
		d.dismiss()
	}))
	await menu(page, 'Copy me.md', 'Copy path')
	expect(await prompted).toBe(`${DIR}/Copy me.md`)

	const zip = page.waitForEvent('download')
	await menu(page, 'Target', 'Download')
	expect((await zip).suggestedFilename()).toMatch(/\.zip$/)
})

test('delete: says the trash bin, and leaves the page it showed', async ({ page }) => {
	await page.goto(`/index.php/apps/moondot/p/${DIR}/Delete%20me.md`)
	await menu(page, 'Delete me.md', 'Delete')
	const dialog = page.getByRole('dialog', { name: 'Delete' })
	await expect(dialog).toContainText('Are you sure you want to delete "Delete me.md"?')
	await expect(dialog).toContainText('trash bin')
	await shot(page, 'files-delete')
	await dialog.getByRole('button', { name: 'Delete' }).click()
	await expect(page).toHaveURL(/\/p\/Projects\/Manage\/$/)
	await expect(row(page, 'Delete me.md')).toHaveCount(0)
	expect(await exists(page, `${DIR}/Delete me.md`)).toBe(false)
})

test('drag and drop: a row onto a folder moves it, files from the computer upload', async ({ page }) => {
	await openManage(page)
	await row(page, 'Drag me.md').dragTo(row(page, 'Target'))
	await expect(toast(page, 'Moved "Drag me.md" to "Target".')).toBeVisible()
	expect(await exists(page, `${DIR}/Target/Drag me.md`)).toBe(true)

	// A file dropped from the computer onto a folder.
	await row(page, 'Target').evaluate((element) => {
		const data = new DataTransfer()
		data.items.add(new File(['# Dropped\n'], 'Dropped.md', { type: 'text/markdown' }))
		for (const type of ['dragenter', 'dragover', 'drop']) {
			element.dispatchEvent(new DragEvent(type, { dataTransfer: data, bubbles: true, cancelable: true }))
		}
	})
	await expect(toast(page, '1 file uploaded.')).toBeVisible()
	expect(await exists(page, `${DIR}/Target/Dropped.md`)).toBe(true)
})

test('upload a file and a folder with the browser\'s chooser', async ({ page }) => {
	await openManage(page)
	let chooser = page.waitForEvent('filechooser')
	await menu(page, 'Target', 'Upload file')
	await (await chooser).setFiles({ name: 'Uploaded.md', mimeType: 'text/markdown', buffer: Buffer.from('# Uploaded\n') })
	await expect(toast(page, '1 file uploaded.')).toBeVisible()
	await expect(row(page, 'Uploaded.md')).toBeVisible()

	// The same name again: refused, nothing overwritten.
	chooser = page.waitForEvent('filechooser')
	await menu(page, 'Target', 'Upload file')
	await (await chooser).setFiles({ name: 'Uploaded.md', mimeType: 'text/markdown', buffer: Buffer.from('other') })
	await expect(toast(page, 'the name is taken already: Uploaded.md')).toBeVisible()
	expect((await api(page, 'GET', `page?path=${encodeURIComponent(`${DIR}/Target/Uploaded.md`)}`)).content).toBe('# Uploaded\n')

	chooser = page.waitForEvent('filechooser')
	await menu(page, 'Target', 'Upload folder')
	await (await chooser).setFiles('tests/e2e/upload/Trip')
	await expect(toast(page, '2 files uploaded.')).toBeVisible()
	expect(await exists(page, `${DIR}/Target/Trip/Day 1.md`)).toBe(true)
	expect(await exists(page, `${DIR}/Target/Trip/photos/logo.svg`)).toBe(true)
})

test('renaming the page being edited asks about its unsaved changes first', async ({ page }) => {
	await page.goto(`/index.php/apps/moondot/p/${DIR}/Edited.md`)
	await page.getByRole('link', { name: 'Edit', exact: true }).click()
	await page.locator('.cm-content').click()
	await page.keyboard.type('Not saved. ')
	const unsavedDialog = page.getByRole('dialog', { name: 'Unsaved changes' })

	await menu(page, 'Edited.md', 'Rename')
	await page.getByRole('dialog', { name: 'Rename' }).getByLabel('New name').fill('Edited later')
	await page.getByRole('dialog', { name: 'Rename' }).getByRole('button', { name: 'Rename' }).click()
	await expect(unsavedDialog).toBeVisible()
	await unsavedDialog.getByRole('button', { name: 'Keep editing' }).click()
	// Nothing renamed, the text still there.
	await expect(page).toHaveURL(/Edited\.md\?edit$/)
	await expect(page.locator('.cm-content')).toContainText('Not saved.')
	expect(await exists(page, `${DIR}/Edited.md`)).toBe(true)

	await menu(page, 'Edited.md', 'Rename')
	await page.getByRole('dialog', { name: 'Rename' }).getByLabel('New name').fill('Edited later')
	await page.getByRole('dialog', { name: 'Rename' }).getByRole('button', { name: 'Rename' }).click()
	await unsavedDialog.getByRole('button', { name: 'Discard changes' }).click()
	await expect(page).toHaveURL(/Edited%20later\.md$/)
	expect(await exists(page, `${DIR}/Edited later.md`)).toBe(true)
})

test('a drop a folder does not take goes nowhere (not into the root)', async ({ page }) => {
	await openManage(page)
	await row(page, 'Nest').click()
	await expect(row(page, 'Child')).toBeVisible()
	await row(page, 'Nest').dragTo(row(page, 'Child'))
	await page.waitForTimeout(1000)
	expect(await exists(page, `${DIR}/Nest/Child/Leaf.md`)).toBe(true)
	expect(await exists(page, 'Nest')).toBe(false)
})
