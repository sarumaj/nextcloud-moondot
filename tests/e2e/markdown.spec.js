// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

// What pages render beyond GitHub Flavored Markdown (Obsidian's callouts, math) and what the
// view does with them (ticking tasks).
import { expect, test } from '@playwright/test'
import { api, login, setRoot, shot } from './helpers.js'

test.beforeEach(async ({ page }) => {
	await login(page)
	await setRoot(page)
})

test('callouts: types, titles, folding, nesting; plain quotes stay', async ({ page }) => {
	await page.goto('/index.php/apps/moondot/p/Projects/Markdown/Callouts.md')
	const article = page.locator('.moondot-markdown')
	const callouts = article.locator('.moondot-callout')
	await expect(callouts).toHaveCount(8)
	await expect(article.locator('blockquote')).toHaveCount(1)

	const note = article.locator('.moondot-callout--note')
	await expect(note.locator('.moondot-callout__title')).toHaveText('Note')
	const tip = article.locator('.moondot-callout--tip')
	await expect(tip.locator('.moondot-callout__title strong')).toHaveText('morning')
	// The type's colour and icon are drawn.
	const style = await tip.evaluate((element) => {
		const box = getComputedStyle(element)
		const icon = getComputedStyle(element.querySelector('.moondot-callout__title'), '::before')
		return { border: box.borderInlineStartColor, icon: icon.maskImage || icon.webkitMaskImage }
	})
	expect(style.border).toBe('rgb(0, 191, 188)')
	expect(style.icon).toContain('data:image/svg+xml')

	// `-` folds closed, a click opens it; `+` starts open.
	const faq = article.locator('details.moondot-callout--question')
	await expect(faq).not.toHaveAttribute('open')
	await expect(faq.getByText('It keeps the soil moist.')).toBeHidden()
	await faq.locator('summary').click()
	await expect(faq.getByText('It keeps the soil moist.')).toBeVisible()
	const frost = article.locator('details.moondot-callout--warning')
	await expect(frost).toHaveAttribute('open')
	await expect(frost.locator('.moondot-callout--example')).toContainText('Straw or fleece.')
	await shot(page, 'callouts')

	// A heading in a closed callout: the contents open it.
	await faq.locator('summary').click()
	await expect(faq).not.toHaveAttribute('open')
	await page.goto('/index.php/apps/moondot/p/Projects/Markdown/Callouts.md#hidden-heading')
	await expect(faq).toHaveAttribute('open')
	await expect(page.locator('#hidden-heading')).toBeInViewport()
})

test('math: inline and displayed, KaTeX loaded only for pages with math, in both themes', async ({ page }) => {
	// Two themes and a reload: over a minute on a busy runner.
	test.slow()
	const katex = []
	page.on('request', (request) => /katex/i.test(request.url()) && katex.push(request.url()))
	await page.goto('/index.php/apps/moondot/p/Projects/Markdown/Callouts.md')
	await expect(page.locator('.moondot-callout').first()).toBeVisible()
	expect(katex).toEqual([])
	await expect(page.locator('style[data-moondot="katex"]')).toHaveCount(0)

	await page.goto('/index.php/apps/moondot/p/Projects/Markdown/Math.md')
	const article = page.locator('.moondot-markdown')
	const formulas = article.locator('.moondot-math')
	await expect(formulas).toHaveCount(4)
	await expect(formulas.nth(0).locator('.katex annotation')).toHaveText('e^{i\\pi} + 1 = 0')
	await expect(article.locator('div.moondot-math--display .katex-display')).toHaveCount(1)
	await expect(article.locator('p .moondot-math--display .katex-display')).toHaveCount(1)
	await expect(article).toContainText('the seeds cost $5 and the soil $6, or $7 escaped.')
	const broken = formulas.nth(3)
	await expect(broken).toHaveClass(/moondot-math--error/)
	await expect(broken).toHaveText('$\\frac{1$')
	// KaTeX's style sheet and fonts came with the formulas.
	await expect(page.locator('style[data-moondot="katex"]')).toHaveCount(1)
	await expect.poll(() => page.evaluate(async () => {
		await document.fonts.ready
		return document.fonts.check('16px KaTeX_Main')
	})).toBe(true)
	expect(katex.some((url) => /KaTeX_Main-Regular.*\.woff2/.test(url))).toBe(true)
	const colours = () => article.evaluate((element) => ({
		text: getComputedStyle(element).color,
		math: getComputedStyle(element.querySelector('.katex')).color,
	}))
	const light = await colours()
	expect(light.math).toBe(light.text)
	await shot(page, 'math')

	await page.request.put('/ocs/v2.php/apps/theming/api/v1/theme/dark/enable', {
		headers: { 'OCS-APIRequest': 'true', requesttoken: await page.evaluate(() => window.OC.requestToken) },
	})
	try {
		await page.reload()
		await expect(article.locator('.katex').first()).toBeVisible()
		const dark = await colours()
		expect(dark.math).toBe(dark.text)
		expect(dark.text).not.toBe(light.text)
		await shot(page, 'math-dark')
	} finally {
		await page.request.delete('/ocs/v2.php/apps/theming/api/v1/theme/dark', {
			headers: { 'OCS-APIRequest': 'true', requesttoken: await page.evaluate(() => window.OC.requestToken) },
		})
	}
})

test('tasks: ticked in the view and written back, never over changes made elsewhere', async ({ page }) => {
	const path = 'Projects/Markdown/Tasks.md'
	const read = () => api(page, 'GET', `page?path=${encodeURIComponent(path)}`)
	const saved = () => page.waitForResponse((r) => r.url().includes('/api/v1/page') && r.request().method() === 'PUT')
	await page.goto(`/index.php/apps/moondot/p/${path}`)
	const article = page.locator('.moondot-markdown')
	const box = (name) => article.getByRole('checkbox', { name, exact: true })
	await expect(article.locator('input.moondot-task')).toHaveCount(4)
	await expect(box('Water the tomatoes')).toBeEnabled()
	const original = (await read()).content

	// Ticks by mouse and keyboard, nested and in a closed callout opened by the reader: each
	// written into its own line (not the look-alike in HTML above), the callout stays open and
	// the box keeps the focus.
	let write = saved()
	await box('Water the tomatoes').check()
	expect((await write).ok()).toBe(true)
	await expect(box('Water the tomatoes')).toBeChecked()
	write = saved()
	await box('Basil').focus()
	await page.keyboard.press('Space')
	await write
	await expect(box('Basil')).toBeChecked()
	await expect(box('Basil')).toBeFocused()
	await article.locator('details summary').click()
	write = saved()
	await box('Mulch the beds').check()
	await write
	await expect(article.locator('details')).toHaveAttribute('open')
	await expect(box('Mulch the beds')).toBeChecked()
	write = saved()
	await box('Buy seeds').uncheck()
	await write
	await expect(box('Buy seeds')).not.toBeChecked()
	expect((await read()).content).toBe(original
		.replace('- [ ] Water', '- [x] Water')
		.replace('- [x] Buy', '- [ ] Buy')
		.replace('- [ ] Basil', '- [x] Basil')
		.replace('> - [ ] Mulch', '> - [x] Mulch'))
	await shot(page, 'tasks')
	await page.reload()
	await expect(box('Water the tomatoes')).toBeChecked()
	await expect(box('Buy seeds')).not.toBeChecked()

	// Changed elsewhere: nothing is written, the page is shown as it is now, a new tick works.
	const other = await read()
	await api(page, 'PUT', 'page', { path, content: other.content.replace('Water the tomatoes', 'Water the beans'), etag: other.etag })
	write = saved()
	await box('Buy seeds').check()
	expect((await write).status()).toBe(409)
	await expect(page.getByText('The page was changed elsewhere. It is shown as it is now.', { exact: true })).toBeVisible()
	await expect(box('Water the beans')).toBeChecked()
	await expect(box('Buy seeds')).not.toBeChecked()
	expect((await read()).content).toContain('- [ ] Buy seeds')
	write = saved()
	await box('Buy seeds').check()
	expect((await write).ok()).toBe(true)
	expect((await read()).content).toContain('- [x] Water the beans\n- [x] Buy seeds')

	// The editor's preview shows the boxes, not for ticking.
	await api(page, 'PUT', 'settings', { layout: 'side' })
	await page.locator('.page-view__edit').click()
	await expect(page.locator('.page-editor__preview input.moondot-task').first()).toBeDisabled()
})
