// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest'
import { renderMarkdown } from '../../src/markdown/render.js'
import { countWords, describeLength, readingMinutes } from '../../src/markdown/wordcount.js'

const index = { pages: ['Note.md', 'folder/Page.md'], images: ['photo.png'] }
const words = (text) => countWords(renderMarkdown(text, { path: 'Words.md', fileUrl: (p) => p, pageUrl: (p) => p, index }).html)

describe('countWords', () => {
	it('counts the words a reader sees', () => {
		expect(words('# Garden plan\n\nWater the **tomatoes** _daily_, 2 times.\n')).toBe(8)
		expect(words('')).toBe(0)
		expect(words('---\ntags: [a, b]\ntitle: Many words here\n---\nOnly three words')).toBe(3)
	})

	it('leaves out comments, link targets, list marks and formulas', () => {
		expect(words('<!-- a hidden note -->\nVisible text')).toBe(2)
		expect(words('[the docs](https://example.org/a/b(c)d) and ![a logo](logo.png)')).toBe(3)
		expect(words('[docs][ref]\n\n[ref]: https://example.org/a')).toBe(1)
		expect(words('1. First\n2. Second\n\n- [ ] one\n- [x] two')).toBe(4)
		expect(words('Area $\\pi r^2$ here')).toBe(2)
	})

	it('keeps what is shown: code, autolinks, brackets in text, cells apart', () => {
		expect(words('`<!-- hello world -->` and\n\n```\n[x] print(x)\n```')).toBe(6)
		expect(words('<https://example.com>')).toBeGreaterThan(0)
		expect(words('Array[x]')).toBe(2)
		expect(words('| a | b |\n| - | - |\n| c | d |')).toBe(4)
	})

	it('counts wikilinks as the renderer shows them, image embeds as none', () => {
		expect(words('See [[folder/Page|the plan]], [[Note]] and ![[photo.png|300]].')).toBe(5)
	})

	it('counts words of languages with and without spaces', () => {
		expect(words('Zażółć gęślą jaźń')).toBe(3)
		expect(words('日本語の文章です')).toBeGreaterThan(1)
	})

	it('stays fast on unclosed brackets, comments and tags', () => {
		const started = performance.now()
		words('[ <!-- <a '.repeat(5000))
		expect(performance.now() - started).toBeLessThan(5000)
	})
})

describe('reading time', () => {
	it('is at least a minute for any words, 200 words a minute', () => {
		expect(readingMinutes(0)).toBe(0)
		expect(readingMinutes(1)).toBe(1)
		expect(readingMinutes(299)).toBe(1)
		expect(readingMinutes(301)).toBe(2)
		expect(readingMinutes(1000)).toBe(5)
	})

	it('is described with the number of words, none for an empty page', () => {
		expect(describeLength(0)).toBeNull()
		expect(describeLength(1)).toEqual({ words: '1 word', time: '1 minute to read' })
		expect(describeLength(1234)).toEqual({ words: '1,234 words', time: '6 minutes to read' })
	})
})
