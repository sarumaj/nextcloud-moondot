// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

// The editor (docs/parity.md: E; DESIGN.md: The editor): CodeMirror with Markdown
// highlighting, the layouts, saving and conflicts, the unsaved changes guard, link
// autocomplete and attachments. Each test edits a page of its own (fixtures: Projects/Editor).
import { expect, test } from '@playwright/test'
import { api, login, row, setRoot, shot } from './helpers.js'

const DIR = 'Projects/Editor'
const edit = (name) => `/index.php/apps/moondot/p/${DIR}/${name}?edit`
const editor = (page) => page.locator('.cm-content')

/** The colour and weight of the first highlighted span with a text (or matching), in the editor. */
async function styleOf(page, text) {
	const span = page.locator('.cm-line span', { hasText: text }).first()
	await expect(span).toBeVisible()
	return span.evaluate((element) => {
		const style = getComputedStyle(element)
		return { color: style.color, weight: style.fontWeight, decoration: style.textDecorationLine }
	})
}

/** Sets the user's layout through the API, as the menu does. */
async function setLayout(page, layout) {
	await api(page, 'PUT', 'settings', { layout })
}

test.beforeEach(async ({ page }) => {
	await login(page)
	await setRoot(page)
})

test('Markdown highlighting: GFM, code in its language, frontmatter, footnotes, HTML', async ({ page }) => {
	// Two themes, a reload and the theming API: over a minute on a busy runner.
	test.slow()
	await setLayout(page, 'side')
	await page.goto(edit('Syntax.md'))
	await expect(editor(page)).toBeVisible()
	const main = await editor(page).evaluate((element) => getComputedStyle(element).color)
	// Headings bold, strong bold, strikethrough struck, links in the link colour.
	expect(Number((await styleOf(page, 'Syntax')).weight)).toBeGreaterThanOrEqual(700)
	expect(Number((await styleOf(page, 'strong')).weight)).toBeGreaterThanOrEqual(700)
	expect((await styleOf(page, 'strike')).decoration).toContain('line-through')
	const link = await styleOf(page, 'link')
	expect(link.color).not.toBe(main)
	// Code in its own language: Python's keyword and string have colours of their own.
	await expect.poll(async () => (await styleOf(page, 'def')).color).not.toBe(main)
	expect((await styleOf(page, '# a comment')).color).not.toBe((await styleOf(page, 'def')).color)
	// Footnotes: the reference and the definition's label.
	expect((await styleOf(page, /^note$/)).color).toBe(link.color)
	// HTML tags.
	expect((await styleOf(page, 'details')).color).not.toBe(main)
	// The preview renders the footnote, and the frontmatter is not shown as text.
	const preview = page.locator('.page-editor__preview .moondot-markdown')
	await expect(preview.locator('.footnotes li')).toContainText('The footnote\'s text')
	await expect(preview).not.toContainText('rating')
	await shot(page, 'editor-syntax-light')
	// The frontmatter is in the properties panel; Edit as YAML shows it highlighted as YAML.
	await expect(editor(page)).not.toContainText('rating')
	await page.getByRole('button', { name: 'Properties menu' }).click()
	await page.getByRole('menuitem', { name: 'Edit as YAML' }).click()
	expect((await styleOf(page, 'rating')).color).not.toBe(main)

	// Nextcloud's dark theme: the editor follows it.
	const before = await editor(page).evaluate((element) => getComputedStyle(element.closest('.cm-editor')).backgroundColor)
	await page.request.put('/ocs/v2.php/apps/theming/api/v1/theme/dark/enable', {
		headers: { 'OCS-APIRequest': 'true', requesttoken: await page.evaluate(() => window.OC.requestToken) },
	})
	try {
		await page.reload()
		await expect(editor(page)).toBeVisible()
		const after = await editor(page).evaluate((element) => getComputedStyle(element.closest('.cm-editor')).backgroundColor)
		expect(after).not.toBe(before)
		await shot(page, 'editor-syntax-dark')
	} finally {
		await page.request.delete('/ocs/v2.php/apps/theming/api/v1/theme/dark', {
			headers: { 'OCS-APIRequest': 'true', requesttoken: await page.evaluate(() => window.OC.requestToken) },
		})
	}
})

test('layouts: the five, remembered per user, never switched by the window', async ({ page }) => {
	await setLayout(page, '')
	await page.goto(edit('Save.md'))
	const editorPane = page.locator('.page-editor__editor')
	const previewPane = page.locator('.page-editor__preview')
	// No choice yet: editor above preview from 768 px on.
	await expect(previewPane).toBeVisible()
	expect((await editorPane.boundingBox()).y).toBeLessThan((await previewPane.boundingBox()).y)

	const choose = async (name) => {
		await page.getByRole('button', { name: 'Layout' }).click()
		await page.getByRole('menuitemradio', { name }).click()
	}
	await choose('Side by side')
	expect((await editorPane.boundingBox()).x).toBeLessThan((await previewPane.boundingBox()).x)
	await shot(page, 'editor-side-by-side')
	await choose('Preview above editor')
	expect((await previewPane.boundingBox()).y).toBeLessThan((await editorPane.boundingBox()).y)
	await choose('Preview only')
	await expect(editorPane).toBeHidden()
	await choose('Editor only')
	await expect(previewPane).toHaveCount(0)
	await choose('Side by side')

	// Remembered: after a reload, and the window's width does not change it.
	await page.reload()
	await expect(previewPane).toBeVisible()
	expect((await editorPane.boundingBox()).x).toBeLessThan((await previewPane.boundingBox()).x)
	await page.setViewportSize({ width: 800, height: 800 })
	await editor(page).click()
	await page.keyboard.type('Typing does not switch it. ')
	expect((await editorPane.boundingBox()).x).toBeLessThan((await previewPane.boundingBox()).x)
	expect((await api(page, 'GET', 'settings')).layout).toBe('side')
})

test('a phone: one pane at a time with a switch', async ({ page }) => {
	await setLayout(page, 'side')
	await page.setViewportSize({ width: 390, height: 844 })
	await page.goto(edit('Save.md'))
	await expect(editor(page)).toBeVisible()
	await expect(page.locator('.page-editor__preview')).toHaveCount(0)
	await expect(page.getByRole('button', { name: 'Layout' })).toHaveCount(0)
	await shot(page, 'editor-phone')
	await page.getByRole('button', { name: 'Preview', exact: true }).click()
	await expect(page.locator('.page-editor__preview')).toContainText('The first line.')
	await expect(editor(page)).toBeHidden()
	await page.getByRole('button', { name: 'Editor', exact: true }).click()
	await expect(editor(page)).toBeVisible()
})

test('saving: the status, Ctrl+S, the formatting bar, the preview follows', async ({ page }) => {
	await setLayout(page, 'above')
	await page.goto(`/index.php/apps/moondot/p/${DIR}/Save.md`)
	await page.getByRole('link', { name: 'Edit', exact: true }).click()
	await expect(page).toHaveURL(/Save\.md\?edit$/)
	const save = page.getByRole('button', { name: 'Save', exact: true })
	await expect(save).toBeDisabled()

	await editor(page).click()
	await page.keyboard.press('ControlOrMeta+End')
	await page.keyboard.type('\nA new word')
	await page.keyboard.press('Shift+ControlOrMeta+ArrowLeft')
	await page.getByRole('button', { name: /^Bold/ }).click()
	await expect(page.locator('.page-editor__status')).toHaveText('Unsaved changes')
	await expect(page.locator('.page-editor__preview strong')).toHaveText('word')
	await page.keyboard.press('ControlOrMeta+s')
	await expect(page.locator('.page-editor__status')).toHaveText('Saved')
	await expect(save).toBeDisabled()
	expect((await api(page, 'GET', `page?path=${encodeURIComponent(`${DIR}/Save.md`)}`)).content).toContain('A new **word**')

	// Lists go on with Enter.
	await page.keyboard.press('End')
	await page.keyboard.type('\n- one\ntwo')
	await expect(page.locator('.cm-line', { hasText: '- two' })).toBeVisible()
	await page.getByRole('button', { name: 'Save', exact: true }).click()
	await expect(page.locator('.page-editor__status')).toHaveText('Saved')
	// The editor stays open after saving; Cancel shows the page.
	await page.getByRole('button', { name: 'Cancel' }).click()
	await expect(page).toHaveURL(/Save\.md$/)
	await expect(page.locator('.page-view .moondot-markdown li')).toHaveText(['one', 'two'])
})

test('a conflict: Reload (undo brings the text back) or Overwrite', async ({ page }) => {
	const path = `${DIR}/Conflict.md`
	await page.goto(edit('Conflict.md'))
	await expect(editor(page)).toContainText('The first line.')
	// Changed elsewhere meanwhile.
	const other = await api(page, 'GET', `page?path=${encodeURIComponent(path)}`)
	await api(page, 'PUT', 'page', { path, content: '# Conflict\n\nChanged elsewhere.\n', etag: other.etag })

	await editor(page).click()
	await page.keyboard.press('ControlOrMeta+End')
	await page.keyboard.type('My line.')
	await page.keyboard.press('ControlOrMeta+s')
	const dialog = page.getByRole('dialog', { name: 'Changed elsewhere' })
	await expect(dialog).toBeVisible()
	await shot(page, 'editor-conflict')
	await dialog.getByRole('button', { name: 'Reload' }).click()
	await expect(editor(page)).toContainText('Changed elsewhere.')
	await expect(page.locator('.page-editor__status')).not.toHaveText('Unsaved changes')
	await page.keyboard.press('ControlOrMeta+z')
	await expect(editor(page)).toContainText('My line.')

	// Changed elsewhere again: this time Overwrite.
	const now = await api(page, 'GET', `page?path=${encodeURIComponent(path)}`)
	await api(page, 'PUT', 'page', { path, content: '# Conflict\n\nAgain elsewhere.\n', etag: now.etag })
	await page.keyboard.press('ControlOrMeta+s')
	await dialog.getByRole('button', { name: 'Overwrite' }).click()
	await expect(page.locator('.page-editor__status')).toHaveText('Saved')
	expect((await api(page, 'GET', `page?path=${encodeURIComponent(path)}`)).content).toContain('My line.')
})

test('unsaved changes: asked before leaving by a link, the tree or the back button', async ({ page }) => {
	// Into the editor inside the app, so that the back button stays in it.
	await page.goto(`/index.php/apps/moondot/p/${DIR}/Guard.md`)
	await page.getByRole('link', { name: 'Edit', exact: true }).click()
	await editor(page).click()
	await page.keyboard.type('Unsaved ')
	const dialog = page.getByRole('dialog', { name: 'Unsaved changes' })

	await row(page, 'Home.md').click()
	await expect(dialog).toBeVisible()
	await shot(page, 'editor-unsaved')
	await dialog.getByRole('button', { name: 'Keep editing' }).click()
	await expect(page).toHaveURL(/Guard\.md\?edit$/)
	await expect(editor(page)).toContainText('Unsaved')

	await page.goBack()
	await expect(dialog).toBeVisible()
	await dialog.getByRole('button', { name: 'Keep editing' }).click()
	await expect(page).toHaveURL(/Guard\.md\?edit$/)

	// Escape leaves the editor too, after asking.
	await editor(page).click()
	await page.keyboard.press('Escape')
	await expect(dialog).toBeVisible()
	await dialog.getByRole('button', { name: 'Discard changes' }).click()
	await expect(page).toHaveURL(/Guard\.md$/)
	await expect(page.locator('.page-view .moondot-markdown')).not.toContainText('Unsaved')

	// Closing the tab with unsaved changes: the browser asks.
	await page.getByRole('link', { name: 'Edit', exact: true }).click()
	await editor(page).click()
	await page.keyboard.type('More ')
	const asked = new Promise((resolve) => page.once('dialog', (d) => {
		resolve(d.type())
		d.accept()
	}))
	await page.close({ runBeforeUnload: true })
	expect(await asked).toBe('beforeunload')
})

test('link autocomplete: pages after "](", headings after "#"', async ({ page }) => {
	await page.goto(edit('Links.md'))
	await editor(page).click()
	await page.keyboard.press('ControlOrMeta+End')
	await page.keyboard.type('\nSee [the plan](../Garden/Pl')
	const options = page.locator('.cm-tooltip-autocomplete li')
	await expect(options.first()).toContainText('../Garden/Plan.md')
	await shot(page, 'editor-autocomplete')
	await page.keyboard.press('Enter')
	await expect(page.locator('.cm-line', { hasText: 'See [the plan](../Garden/Plan.md)' })).toBeVisible()

	await page.keyboard.press('End')
	await page.keyboard.type(' and [below](#sec')
	await expect(options.first()).toContainText('second-heading')
	// CodeMirror ignores Enter in the first moment of a list (against accidents).
	await page.waitForTimeout(300)
	await page.keyboard.press('Enter')
	await expect(page.locator('.cm-line', { hasText: '[below](#second-heading)' })).toBeVisible()
})

test('a dropped file is uploaded into attachments and linked', async ({ page }) => {
	await page.goto(edit('Upload.md'))
	await expect(editor(page)).toBeVisible()
	const box = await page.locator('.cm-line', { hasText: 'Drop here.' }).boundingBox()
	await editor(page).evaluate((element, { x, y }) => {
		const data = new DataTransfer()
		// A 1×1 PNG.
		const bytes = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0))
		data.items.add(new File([bytes], 'dot.png', { type: 'image/png' }))
		element.dispatchEvent(new DragEvent('drop', { dataTransfer: data, clientX: x, clientY: y, bubbles: true, cancelable: true }))
	}, { x: box.x + box.width - 2, y: box.y + box.height / 2 })
	await expect(page.locator('.cm-line', { hasText: '![dot.png](attachments/dot.png)' })).toBeVisible()
	await expect(page.locator('.page-editor__preview img[alt="dot.png"]')).toBeVisible()
	await expect.poll(() => page.locator('.page-editor__preview img[alt="dot.png"]').evaluate((img) => img.naturalWidth)).toBe(1)
	await expect(row(page, 'attachments')).toBeVisible()
})

test('word count: in the view\'s footer and the editor, counted again after typing', async ({ page }) => {
	await page.goto(`/index.php/apps/moondot/p/${DIR}/Words.md`)
	await expect(page.locator('.page-view__length')).toHaveText('6 words · 1 minute to read')
	await setLayout(page, 'side')
	await page.goto(edit('Words.md'))
	const length = page.locator('.page-editor__length')
	await expect(length).toHaveText('6 words')
	await expect(length).toHaveAttribute('title', '1 minute to read')
	await editor(page).click()
	await page.keyboard.press('Control+End')
	await page.keyboard.type(' Six seven.')
	await expect(length).toHaveText('8 words')
	await shot(page, 'word-count')
})
