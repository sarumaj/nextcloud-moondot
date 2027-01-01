// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

// The tree, the pages and the URLs (docs/parity.md: W, T, P, R, M-1), with the long-name fix.
import { expect, test } from '@playwright/test'
import { login, row, setRoot, shot } from './helpers.js'

test.beforeEach(async ({ page }) => {
	await login(page)
})

test('first run: the root is chosen with the folder picker', async ({ page }) => {
	await setRoot(page, '')
		.catch(() => {}) // '' is refused: the root stays as it is
	await page.request.put('/index.php/apps/moondot/api/v1/settings', {
		headers: { requesttoken: await page.evaluate(() => window.OC.requestToken) },
		data: { root: '/Notebook' },
	})
	await page.goto('/index.php/apps/moondot/')
	// The navigation's header: the Moondot folder's name and path, and a button to change it.
	const header = page.getByRole('region', { name: 'Moondot folder' })
	await expect(header).toContainText('Notebook')
	await expect(header).toContainText('/Notebook')
	await header.getByRole('button', { name: 'Change folder' }).click()
	const picker = page.getByRole('dialog')
	await expect(picker).toBeVisible()
	// Only folders are offered.
	await expect(picker.getByText('Home.md')).toHaveCount(0)
	await picker.getByRole('button', { name: 'Select folder' }).click()
	await expect(row(page, 'Home.md')).toBeVisible()
	await shot(page, 'root-chosen')
})

test('the tree: folders first, long names cut, never scrolled sideways', async ({ page }) => {
	await setRoot(page)
	await page.goto('/index.php/apps/moondot/')
	const names = await page.locator('.wiki-tree__list > .tree-item > .tree-item__row .tree-item__name').allInnerTexts()
	expect(names).toEqual(['assets', 'Notes', 'Projects', 'Home.md'])

	await row(page, 'Notes').click()
	await row(page, 'This is an extremely long').click()
	await row(page, 'Projects').click()
	await row(page, 'A folder with a really long').click()
	await expect(row(page, 'Another rather long page')).toBeVisible()
	await expect(page).toHaveURL(/This%20is%20an%20extremely/)

	const tree = page.locator('.wiki-tree')
	const geometry = await tree.evaluate((element) => ({
		scrollLeft: element.scrollLeft,
		overflow: element.scrollWidth - element.clientWidth,
		widest: Math.max(...[...element.querySelectorAll('.tree-item__row')].map((r) => r.getBoundingClientRect().right)),
		right: element.getBoundingClientRect().right,
	}))
	expect(geometry.scrollLeft).toBe(0)
	expect(geometry.overflow).toBeLessThanOrEqual(0)
	expect(geometry.widest).toBeLessThanOrEqual(geometry.right + 1)
	// Icons sit on the name's line.
	const offsets = await tree.evaluate((element) => [...element.querySelectorAll('.tree-item__row')].map((r) => {
		const middle = (box) => box.top + box.height / 2
		return Math.abs(middle(r.querySelector('.tree-item__icon svg').getBoundingClientRect())
			- middle(r.querySelector('.tree-item__name').getBoundingClientRect()))
	}))
	expect(Math.max(...offsets)).toBeLessThanOrEqual(2)
	// The chevrons and icons of the other rows stay in view (sideways: the sections above the
	// tree and the pages earlier tests made can push the last row below the window).
	await row(page, 'Home.md').scrollIntoViewIfNeeded()
	await expect(row(page, 'Home.md').locator('.tree-item__icon')).toBeInViewport()
	const name = row(page, 'This is an extremely long').locator('.tree-item__name')
	expect(await name.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true)
	await expect(row(page, 'This is an extremely long')).toHaveAttribute('title', /should not push the navigation pane off the screen\.md$/)
	await shot(page, 'long-names')
})

test('a page: GFM, code, a diagram, an image, contents, previous and next', async ({ page }) => {
	await setRoot(page)
	await page.goto('/index.php/apps/moondot/p/Home.md')
	const article = page.locator('.moondot-markdown')
	await expect(article.locator('table')).toBeVisible()
	// The task list's boxes, which the admin may tick.
	await expect(article.locator('input.moondot-task:enabled')).toHaveCount(2)
	await expect(article.locator('pre code.hljs .hljs-keyword').first()).toBeVisible()
	await expect(article.locator('.moondot-mermaid svg')).toBeVisible()
	const image = article.locator('img[alt=Logo]')
	await expect(image).toBeVisible()
	// An SVG: WebDAV serves it as text/plain, the page shows it from a Blob.
	await image.scrollIntoViewIfNeeded() // loading="lazy"
	await expect.poll(() => image.evaluate((img) => img.complete && img.naturalWidth)).toBeGreaterThan(0)
	// "# Home" opens the page: shown once, as the title (which keeps its id), not in the contents.
	await expect(page.locator('.page-view h1')).toHaveText(['Home'])
	await expect(page.locator('.page-view__title')).toHaveAttribute('id', 'home')
	await expect(page.locator('.toc__link')).toHaveText(['Lists', 'Code', 'Diagram', 'Table'])
	await page.locator('.toc__link', { hasText: 'Table' }).click()
	await expect(page).toHaveURL(/#table$/)
	await expect(page.locator('.prev-next__link')).toHaveCount(1)
	await shot(page, 'page')
})

test('frontmatter is not shown as text', async ({ page }) => {
	await setRoot(page)
	await page.goto('/index.php/apps/moondot/p/Projects/Garden/Plan.md')
	await expect(page.locator('.moondot-markdown h1')).toHaveText('Garden plan')
	await expect(page.locator('.moondot-markdown')).not.toContainText('cssclasses')
})

test('links, deep links and the back button', async ({ page }) => {
	await setRoot(page)
	await page.goto('/index.php/apps/moondot/p/Home.md')
	await page.locator('.moondot-markdown a', { hasText: 'Garden plan' }).click()
	await expect(page).toHaveURL(/\/p\/Projects\/Garden\/Plan\.md$/)
	await expect(row(page, 'Plan.md')).toHaveAttribute('aria-current', 'page')
	await page.reload()
	await expect(page.locator('.page-view__title')).toHaveText('Plan')
	await expect(row(page, 'Plan.md')).toBeVisible()
	await page.goBack()
	await expect(page).toHaveURL(/\/p\/Home\.md$/)
	await page.goto('/index.php/apps/moondot/p/Projects/')
	await expect(page.locator('.folder-view__title')).toHaveText('Projects')
	await page.locator('.wiki-breadcrumbs a').first().click()
	await expect(page.locator('.folder-view__title')).toHaveText('Notebook')
})

test('All files and another file', async ({ page }) => {
	await setRoot(page)
	await page.goto('/index.php/apps/moondot/')
	await page.getByRole('button', { name: 'All files' }).click()
	await row(page, 'Notes').click()
	await row(page, 'readme.txt').click()
	await expect(page.locator('.resource-view__path')).toHaveText('Notes/readme.txt')
	await page.getByRole('button', { name: 'Markdown' }).click()
	await expect(row(page, 'readme.txt')).toHaveCount(0)
})

test('a page cannot run scripts or restyle the app', async ({ page }) => {
	await setRoot(page)
	await page.goto('/index.php/apps/moondot/p/Notes/Unsafe.md')
	await expect(page.locator('.moondot-markdown')).toContainText('Text after.')
	await page.locator('.moondot-markdown a', { hasText: 'a link' }).click().catch(() => {})
	expect(await page.evaluate(() => window.moondotXss)).toBeUndefined()
	await expect(page.locator('.moondot-markdown [id=content], .moondot-markdown [style]')).toHaveCount(0)
})

test('a phone: the navigation is a drawer', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 })
	await setRoot(page)
	await page.goto('/index.php/apps/moondot/p/Home.md')
	const article = page.locator('.moondot-markdown')
	await expect(article).toBeVisible()
	expect((await article.boundingBox()).width).toBeGreaterThan(300)
	await shot(page, 'phone')
})
