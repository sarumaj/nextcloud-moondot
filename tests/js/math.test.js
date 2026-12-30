// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest'
import { renderMath } from '../../src/markdown/enhance.js'
import { blockMath, inlineMath, maskMath } from '../../src/markdown/math.js'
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

	it('stops at a $ that cannot close and at a code span', () => {
		expect(inlineMath('$5 and $6. Let $x$ be')).toBeNull()
		expect(inlineMath('$5, then `$x$`.')).toBeNull()
		expect(inlineMath('$$a\\$$$ holds')).toEqual({ raw: '$$a\\$$$', tex: 'a\\$', display: true })
	})

	it('reads blocks that end their line only', () => {
		expect(blockMath('$$\na\n+ b\n$$\nafter')).toEqual({ raw: '$$\na\n+ b\n$$\n', tex: 'a\n+ b' })
		expect(blockMath('$$a$$ and $$b$$')).toBeNull()
		expect(blockMath('    $$a$$')).toBeNull()
	})

	it('masks formulas for the emphasis search, keeping the length', () => {
		const src = '*The product $a*b$ is $5 and $$c*d$$.*'
		const masked = maskMath(src)
		expect(masked).toBe('*The product $aaa$ is $5 and $$aaa$$.*')
		expect(masked).toHaveLength(src.length)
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

	it('finds formulas after prices, beside code and links, and in emphasis', () => {
		expect(formulas(render('Costs $5 and $6. Let $x$ be real.'))).toEqual([[false, 'x']])
		const code = render('Cost $5, then `$x$` and [a link](https://example.org/a) $y$.')
		expect(code).toContain('<code>$x$</code>')
		expect(code).toContain('<a href="https://example.org/a"')
		expect(formulas(code)).toEqual([[false, 'y']])
		const em = render('*The product $a*b$ is positive.* **$c_1 * d$**')
		expect(em).toMatch(/^<p><em>The product <span[^>]*>\$a\*b\$<\/span> is positive\.<\/em> <strong><span/)
	})

	it('reads two displayed formulas in one line and a block right after text', () => {
		expect(formulas(render('$$a$$ and $$b$$'))).toEqual([[true, 'a'], [true, 'b']])
		const html = render('Some explanation\n$$\na\n+ b\n$$\nand more.')
		expect(formulas(html)).toEqual([[true, 'a\n+ b']])
		expect(html).not.toContain('<ul>')
		expect(html).toContain('<p>Some explanation</p>')
		expect(html).toContain('<p>and more.</p>')
	})

	it('keeps a paragraph whole when a line starts with an inline display formula', () => {
		expect(render('Text\n$$a$$ and $$b$$ on.')).toMatch(/^<p>Text\n<span[^>]*>\$\$a\$\$<\/span> and <span[^>]*>\$\$b\$\$<\/span> on\.<\/p>/)
	})

	it('reads an escaped pipe in a table cell as a pipe of the formula', () => {
		expect(formulas(render('| x |\n| - |\n| $\\|a\\|$ |'))).toEqual([[false, '|a|']])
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
		root.innerHTML = render('$\\rule{50em}{50em}$ $\\htmlStyle{color:red}{z}$ $\\includegraphics{x.png}$')
		await renderMath(root)
		expect(root.querySelector('img')).toBeNull()
		const drawn = [...root.querySelectorAll('.katex-html')].map((el) => el.innerHTML).join('')
		expect(drawn).toContain('20em')
		expect(drawn).not.toContain('50em')
		expect(drawn).not.toContain('color:red')
	})
})
