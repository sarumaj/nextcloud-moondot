// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest'
import { renderMarkdown } from '../../src/markdown/render.js'
import { newPagePath, parseWikilink, resolveWikilink, wikilinkText } from '../../src/markdown/wikilinks.js'

const index = {
	pages: ['Home.md', 'Plan.md', 'Projects/Garden/Plan.md', 'Projects/Garden/Seeds.md', 'Notes/Recipes.md', 'Archive/Old/Recipes.md', 'Notes/Version 1.2.md'],
	images: ['assets/logo.svg', 'Projects/Garden/attachments/Bed One.png'],
}
const context = {
	path: 'Projects/Garden/Seeds.md',
	fileUrl: (p) => `/dav/${p}`,
	pageUrl: (p) => `/app/p/${p}`,
	index,
}
function render(text, options = {}) {
	const div = document.createElement('div')
	div.innerHTML = renderMarkdown(text, { ...context, ...options }).html
	return div
}

describe('parseWikilink', () => {
	it('reads the target, heading, block and alias', () => {
		expect(parseWikilink('Plan')).toEqual({ target: 'Plan', heading: null, block: null, alias: null })
		expect(parseWikilink('Plan#Soil|the soil')).toEqual({ target: 'Plan', heading: 'Soil', block: null, alias: 'the soil' })
		expect(parseWikilink('Plan#^abc123')).toEqual({ target: 'Plan', heading: null, block: 'abc123', alias: null })
		expect(parseWikilink('#Top')).toEqual({ target: '', heading: 'Top', block: null, alias: null })
		expect(parseWikilink('Plan#A#B')).toMatchObject({ heading: 'B' })
		expect(parseWikilink('Plan\\|text')).toMatchObject({ target: 'Plan', alias: 'text' })
	})

	it('shows the alias, else the name and the heading as Obsidian', () => {
		expect(wikilinkText(parseWikilink('Plan.md'))).toBe('Plan')
		expect(wikilinkText(parseWikilink('Plan#Soil'))).toBe('Plan > Soil')
		expect(wikilinkText(parseWikilink('Plan#^b1'))).toBe('Plan > ^b1')
		expect(wikilinkText(parseWikilink('#Soil'))).toBe('Soil')
		expect(wikilinkText(parseWikilink('Plan|Our plan'))).toBe('Our plan')
	})
})

describe('resolveWikilink', () => {
	const from = 'Projects/Garden/Seeds.md'
	it('finds a page by name anywhere, case ignored, with or without .md', () => {
		expect(resolveWikilink('recipes', from, index)).toBe('Notes/Recipes.md')
		expect(resolveWikilink('Home.md', from, index)).toBe('Home.md')
		expect(resolveWikilink('Version 1.2', from, index)).toBe('Notes/Version 1.2.md')
		expect(resolveWikilink('logo.svg', from, index)).toBe('assets/logo.svg')
	})

	it('prefers the page\'s own folder, then the shortest path', () => {
		expect(resolveWikilink('Plan', from, index)).toBe('Projects/Garden/Plan.md')
		expect(resolveWikilink('Plan', 'Notes/Recipes.md', index)).toBe('Plan.md')
		expect(resolveWikilink('Recipes', 'Home.md', index)).toBe('Notes/Recipes.md')
	})

	it('matches folders in the name, relative paths, and nothing else', () => {
		expect(resolveWikilink('Old/Recipes', from, index)).toBe('Archive/Old/Recipes.md')
		expect(resolveWikilink('Garden/Plan', 'Home.md', index)).toBe('Projects/Garden/Plan.md')
		expect(resolveWikilink('../../Plan', from, index)).toBe('Plan.md')
		expect(resolveWikilink('lan', from, index)).toBeNull()
		expect(resolveWikilink('Nowhere', from, index)).toBeNull()
		expect(resolveWikilink('', from, index)).toBe(from)
	})

	it('finds pages with dots in their names, and ignores the case of relative paths', () => {
		const dotted = { pages: ['Notes/Node.js.md', 'example.com.md'], images: [] }
		expect(resolveWikilink('Node.js', 'Home.md', dotted)).toBe('Notes/Node.js.md')
		expect(resolveWikilink('example.com', 'Home.md', dotted)).toBe('example.com.md')
		expect(resolveWikilink('./node.js', 'Notes/Other.md', dotted)).toBe('Notes/Node.js.md')
		expect(resolveWikilink('../../x', 'Home.md', dotted)).toBeNull()
	})

	it('puts new pages beside the page, or from the root with folders', () => {
		expect(newPagePath('Ideas', from)).toBe('Projects/Garden/Ideas.md')
		expect(newPagePath('Ideas/Later', from)).toBe('Ideas/Later.md')
		expect(newPagePath('Ideas.md', 'Home.md')).toBe('Ideas.md')
		expect(newPagePath('../../Out', 'Home.md')).toBeNull()
	})
})

describe('wikilinks in a page', () => {
	it('become links of the app, with the heading\'s id', () => {
		const a = render('See [[Plan#Soil and water|the plan]].').querySelector('a')
		expect(a.textContent).toBe('the plan')
		expect(a.dataset.page).toBe('Projects/Garden/Plan.md')
		expect(a.dataset.heading).toBe('soil-and-water')
		expect(a.getAttribute('href')).toBe('/app/p/Projects/Garden/Plan.md#soil-and-water')
		expect(a.className).toBe('moondot-wikilink')
	})

	it('link a heading of the page itself, and a block of another page to that page', () => {
		expect(render('[[#Sowing time]]').querySelector('a').getAttribute('href')).toBe('#sowing-time')
		const block = render('[[Recipes#^abc]]').querySelector('a')
		expect(block.dataset.page).toBe('Notes/Recipes.md')
		expect(block.dataset.heading).toBeUndefined()
	})

	it('mark links to no page as new, beside the page', () => {
		const a = render('[[Ideas for spring]]').querySelector('a')
		expect(a.classList.contains('moondot-wikilink--new')).toBe(true)
		expect(a.dataset.page).toBe('Projects/Garden/Ideas for spring.md')
		expect(a.textContent).toBe('Ideas for spring')
	})

	it('embed images, sized, found by name; other embeds are links', () => {
		const div = render('![[Bed One.png|300]] ![[logo.svg|The logo]] ![[Plan]]')
		const [bed, logo] = div.querySelectorAll('img')
		expect(bed.getAttribute('src')).toBe('/dav/Projects/Garden/attachments/Bed One.png')
		expect(bed.getAttribute('width')).toBe('300')
		expect(bed.getAttribute('alt')).toBe('Bed One.png')
		expect(logo.getAttribute('src')).toBe('/dav/assets/logo.svg')
		expect(logo.getAttribute('alt')).toBe('The logo')
		expect(div.querySelector('a.moondot-embed').dataset.page).toBe('Projects/Garden/Plan.md')
	})

	it('take the path as written while the index is not known, never marked new', () => {
		const a = render('[[Ideas]]', { index: null }).querySelector('a')
		expect(a.dataset.page).toBe('Projects/Garden/Ideas.md')
		expect(a.classList.contains('moondot-wikilink--new')).toBe(false)
		expect(render('[[report.pdf]]').querySelector('a').dataset.file).toBe('Projects/Garden/report.pdf')
	})

	it('stay text in code, and are escaped', () => {
		expect(render('`[[Plan]]`').querySelector('a')).toBeNull()
		const div = render('[[<img src=x onerror=alert(1)>]] [[Plan|<b>bold</b>]]')
		expect(div.querySelector('img')).toBeNull()
		expect(div.querySelector('a').textContent).toBe('<img src=x onerror=alert(1)>')
		expect(div.querySelector('b')).toBeNull()
		expect(div.querySelectorAll('a')[1].textContent).toBe('<b>bold</b>')
	})

	it('leave Markdown links alone that look like them', () => {
		const inline = render('[[Plan]](https://example.org)').querySelector('a')
		expect(inline.getAttribute('href')).toBe('https://example.org')
		expect(inline.textContent).toBe('[Plan]')
		const outer = render('[see [[Plan]]](https://example.org)').querySelectorAll('a')
		expect(outer).toHaveLength(1)
		expect(outer[0].getAttribute('href')).toBe('https://example.org')
	})

	it('are rendered as text when they would leave the wiki', () => {
		const div = render('[[../../../Out]]', { path: 'Home.md' })
		expect(div.querySelector('a')).toBeNull()
		expect(div.querySelector('span.moondot-wikilink').textContent).toBe('../../../Out')
	})

	it('work in callout titles', () => {
		const a = render('> [!tip] See [[Plan]]\n> Body').querySelector('.moondot-callout__title a')
		expect(a.dataset.page).toBe('Projects/Garden/Plan.md')
	})

	it('work in tables with an escaped bar', () => {
		const a = render('| a |\n| - |\n| [[Plan\\|the plan]] |').querySelector('td a')
		expect(a.textContent).toBe('the plan')
		expect(a.dataset.page).toBe('Projects/Garden/Plan.md')
	})
})
