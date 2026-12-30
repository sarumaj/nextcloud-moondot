// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest'
import { renderMath } from '../../src/markdown/enhance.js'
import { inlineMath } from '../../src/markdown/math.js'
import { renderMarkdown } from '../../src/markdown/render.js'

function render(text) {
	return renderMarkdown(text, {
		path: 'Notes/Maths.md',
		fileUrl: (p) => `/dav/${p}`,
		pageUrl: (p) => `/app/p/${p}`,
	}).html
}

/** The formulas of the rendered HTML: [display, tex]. */
function formulas(html) {
	const div = document.createElement('div')
	div.innerHTML = html
	return [...div.querySelectorAll('.moondot-math')].map((el) => [el.classList.contains('moondot-math--display'), decodeURIComponent(el.dataset.tex)])
}

describe('inlineMath (Obsidian\'s rules)', () => {
	it('reads $…$ and $$…$$', () => {
		expect(inlineMath('$x^2$ and more')).toEqual({ raw: '$x^2$', tex: 'x^2', display: false })
		expect(inlineMath('$x$')).toEqual({ raw: '$x$', tex: 'x', display: false })
		expect(inlineMath('$$ \\sum_i i $$ after')).toEqual({ raw: '$$ \\sum_i i $$', tex: '\\sum_i i', display: true })
	})

	it('needs no space inside the dollars and no digit after the closing one', () => {
		expect(inlineMath('$ x$')).toBeNull()
		expect(inlineMath('$x $')).toBeNull()
		expect(inlineMath('$5 and $6')).toBeNull()
		expect(inlineMath('$a$5')).toBeNull()
		expect(inlineMath('$$ $$')).toBeNull()
		expect(inlineMath('$x')).toBeNull()
	})

	it('skips escaped dollars inside a formula and ends at a blank line', () => {
		expect(inlineMath('$\\$5 + y$')).toEqual({ raw: '$\\$5 + y$', tex: '\\$5 + y', display: false })
		expect(inlineMath('$a\nb$')?.tex).toBe('a\nb')
		expect(inlineMath('$a\n\nb$')).toBeNull()
		expect(inlineMath('$$a\n  \nb$$')).toBeNull()
	})
})

describe('math in the rendered page', () => {
	it('makes placeholders that show the source', () => {
		const html = render('Euler: $e^{i\\pi} + 1 = 0$.\n\n$$\n\\int_0^1 x\\,dx = \\frac{1}{2}\n$$\n')
		expect(formulas(html)).toEqual([[false, 'e^{i\\pi} + 1 = 0'], [true, '\\int_0^1 x\\,dx = \\frac{1}{2}']])
		expect(html).toContain('<span class="moondot-math" data-tex="')
		expect(html).toContain('>$e^{i\\pi} + 1 = 0$</span>')
		expect(html).toContain('<div class="moondot-math moondot-math--display" data-tex="')
	})

	it('leaves prices, escaped dollars and code alone', () => {
		expect(formulas(render('It costs $5 and $6 today.'))).toEqual([])
		expect(formulas(render('Not \\$x\\$ here, nor `$y$` or\n\n```\n$z$\n```'))).toEqual([])
		expect(render('Price: \\$5')).toContain('Price: $5')
	})

	it('reads display math inside a paragraph and in lists, quotes and tables', () => {
		expect(formulas(render('So $$a = b$$ holds.'))).toEqual([[true, 'a = b']])
		expect(formulas(render('- $a$\n\n> $$b$$\n\n| x |\n| - |\n| $c$ |'))).toEqual([[false, 'a'], [true, 'b'], [false, 'c']])
	})

	it('keeps markup in a formula as text', () => {
		const html = render('$<img src=x onerror=alert(1)>$ and $a --> b ]> c$')
		expect(html).not.toContain('<img')
		expect(formulas(html)).toEqual([[false, '<img src=x onerror=alert(1)>'], [false, 'a --> b ]> c']])
	})
})

describe('renderMath', () => {
	it('draws formulas with KaTeX and marks errors', async () => {
		const root = document.createElement('div')
		root.innerHTML = render('$x^2$ and $\\frac{1$\n\n$$\\sqrt{2}$$')
		await renderMath(root)
		const [inline, broken, display] = root.querySelectorAll('.moondot-math')
		expect(inline.querySelector('.katex')).not.toBeNull()
		expect(inline.querySelector('annotation')?.textContent).toBe('x^2')
		expect(display.querySelector('.katex-display')).not.toBeNull()
		expect(broken.classList.contains('moondot-math--error')).toBe(true)
		expect(broken.textContent).toBe('$\\frac{1$')
		expect(broken.title).not.toBe('')
	})

	it('trusts no links or classes of the page', async () => {
		const root = document.createElement('div')
		root.innerHTML = render('$\\href{javascript:alert(1)}{x}$ $\\htmlClass{evil}{y}$')
		await renderMath(root)
		expect(root.querySelector('a, [href]')).toBeNull()
		expect(root.querySelector('.evil')).toBeNull()
	})
})
