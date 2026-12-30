// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest'
import { splitFrontmatter } from '../../src/frontmatter/split.js'
import { renderMarkdown, tableOfContents, withoutTitleHeading } from '../../src/markdown/render.js'

const context = {
	path: 'Projects/Garden/Plan.md',
	fileUrl: (p) => `/dav/${p}`,
	pageUrl: (p) => `/app/p/${p}`,
}
const render = (text) => renderMarkdown(text, context)

describe('renderMarkdown', () => {
	it('renders GFM', () => {
		const { html } = render('| a |\n| - |\n| b |\n\n- [ ] todo\n- [x] done\n\n~~gone~~ and\nno break')
		expect(html).toContain('<table>')
		expect(html).toContain('<input disabled="" type="checkbox"> todo')
		expect(html).toContain('<del>gone</del>')
		expect(html).toContain('and\nno break')
	})

	it('gives headings ids that the table of contents shares', () => {
		const { html, headings } = render('# Notes\n## Notes\n#### Deep\n### Écoute & co')
		expect(headings.map((h) => h.id)).toEqual(['notes', 'notes-2', 'deep', 'ecoute-co'])
		expect(html).toContain('<h2 id="notes-2">')
		expect(tableOfContents(headings).map((h) => h.id)).toEqual(['notes', 'notes-2', 'ecoute-co'])
	})

	it('leaves out the frontmatter', () => {
		const { html, headings } = render('---\ntags: [a]\n---\n# Title\n')
		expect(html).not.toContain('tags')
		expect(headings).toHaveLength(1)
	})

	it('turns mermaid fences into placeholders and keeps code for highlighting', () => {
		const { html } = render('```mermaid\ngraph TD\n  A-->B\n```\n\n```python\nx = "<b>"\n```')
		expect(html).toContain('class="moondot-mermaid"')
		expect(html).toContain(`data-source="${encodeURIComponent('graph TD\n  A-->B')}"`)
		expect(html).toContain('<code class="language-python">x = "&lt;b&gt;"</code>')
	})

	it('resolves images and links', () => {
		const { html } = render('![i](img/a%20b.png?x=1) ![o](../../../out.png) ![e](https://example.org/e.png)\n\n[h](../../Home.md#top) [f](doc.pdf) [w](https://example.org) [m](mailto:a@b.c) [a](#here)')
		expect(html).toContain('src="/dav/Projects/Garden/img/a b.png?x=1"')
		expect(html).toMatch(/<img alt="o" loading="lazy">/)
		expect(html).toContain('src="https://example.org/e.png"')
		expect(html).toContain('href="/app/p/Home.md#top" data-page="Home.md" data-heading="top"')
		expect(html).toContain('data-file="Projects/Garden/doc.pdf"')
		expect(html).toMatch(/href="https:\/\/example.org" target="_blank" rel="noopener noreferrer"/)
		expect(html).toContain('href="mailto:a@b.c"')
		expect(html).toContain('href="#here"')
	})

	it('keeps pages from bringing scripts, styles, forms and ids into the app', () => {
		const { html } = render('<script>alert(1)</script><style>body{}</style><form><input name="x"></form>'
			+ '<img src=x onerror=alert(1)><a href="javascript:alert(1)">j</a><div id="content" style="color:red">d</div><iframe src="x"></iframe>')
		expect(html).not.toMatch(/script|<style|<form|<input|onerror|javascript:|id="content"|style=|iframe/)
		expect(html).toContain('<div>d</div>')
	})
})

describe('splitFrontmatter', () => {
	it('cuts byte for byte', () => {
		for (const text of ['---\na: 1\n---\nbody', '---\r\na: 1\r\n...\r\nbody', '---\n---\n', '---  \nx: y\n---']) {
			const parts = splitFrontmatter(text)
			expect(parts).not.toBeNull()
			expect(parts.open + parts.yaml + parts.close + parts.body).toBe(text)
		}
		expect(splitFrontmatter('---\na: 1\n---\nbody').yaml).toBe('a: 1\n')
	})

	it('needs the fence on the first line and a closing one', () => {
		expect(splitFrontmatter('# x\n---\na: 1\n---\n')).toBeNull()
		expect(splitFrontmatter('---\na: 1\n')).toBeNull()
		expect(splitFrontmatter('----\na: 1\n---\n')).toBeNull()
	})

	it('reads the destinations link autocomplete writes as the same paths', () => {
		const { html } = render('[a](../../a%26copy;.md) [b](abc%3Adef.md) [c](My%20page%20%28old%29.md)')
		expect(html).toContain('data-page="a&amp;copy;.md"')
		expect(html).toContain('data-page="Projects/Garden/abc:def.md"')
		expect(html).toContain('data-page="Projects/Garden/My page (old).md"')
	})

	it('renders footnotes with working anchors', () => {
		const { html, headings } = render('Text[^1].\n\n[^1]: The note.\n')
		expect(html).toContain('id="footnote-ref-1"')
		expect(html).toContain('href="#footnote-1"')
		expect(html).toContain('<li id="footnote-1">')
		expect(headings).toHaveLength(0)
	})

	it('keeps ids only on headings and footnotes', () => {
		const { html } = render('<div id="footnote-x">a</div> <a id="footnote-y">b</a> <a id="app">c</a>')
		expect(html).not.toContain('id="footnote-x"')
		expect(html).toContain('id="footnote-y"')
		expect(html).not.toContain('id="app"')
	})
})

describe('withoutTitleHeading', () => {
	it('drops a first h1 that says the title, from the HTML and the headings', () => {
		const result = withoutTitleHeading(render('# Big  page\n\nText.\n\n## Part\n'), 'Big page')
		expect(result.html).not.toContain('<h1')
		expect(result.html).toContain('Text.')
		expect(result.headings.map((h) => h.text)).toEqual(['Part'])
		expect(result.titleId).toBe(render('# Big  page\n').headings[0].id)
	})

	it('keeps an h1 with markup, such as a link', () => {
		expect(withoutTitleHeading(render('# [Home](https://example.com)\n'), 'Home').html).toContain('<h1')
	})

	it('keeps an h1 that says something else, or that is not the first block', () => {
		expect(withoutTitleHeading(render('# Other\n'), 'Big page').html).toContain('<h1')
		expect(withoutTitleHeading(render('Intro.\n\n# Big page\n'), 'Big page').html).toContain('<h1')
		expect(withoutTitleHeading(render('## Big page\n'), 'Big page').html).toContain('<h2')
	})
})
