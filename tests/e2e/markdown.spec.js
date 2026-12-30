// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

// What pages render beyond GitHub Flavored Markdown: Obsidian's callouts.
import { expect, test } from '@playwright/test'
import { login, setRoot, shot } from './helpers.js'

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
