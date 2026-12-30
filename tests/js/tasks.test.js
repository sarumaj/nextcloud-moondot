// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest'
import { renderMarkdown } from '../../src/markdown/render.js'
import { locateTask, setTaskAt, taskCandidates, taskStates } from '../../src/markdown/tasks.js'

const html = (text) => renderMarkdown(text, { path: 'Tasks.md', fileUrl: (p) => p, pageUrl: (p) => p }).html
const states = (text) => taskStates(html(text))

/** The text after ticking or unticking the `box`-th rendered box, or null when it cannot be. */
function tick(text, box) {
	const at = locateTask(text, box, states)
	return at === null ? null : setTaskAt(text, at, text[at] === ' ')
}

describe('taskStates', () => {
	it('reads marked\'s boxes only, not a page\'s own HTML', () => {
		expect(states('- [ ] a\n- [x] b\n')).toEqual([false, true])
		const own = html('<input type="checkbox" disabled class="moondot-task" data-moondot-task="x">\n\n- [ ] real\n')
		expect(taskStates(own)).toEqual([false])
		expect(own).not.toContain('data-moondot-task')
		expect(own.split('\n')[0]).toMatch(/^<input [^>]*>$/)
		expect(own.split('\n')[0]).not.toContain('moondot-task')
	})
})

describe('taskCandidates', () => {
	it('proposes list items with brackets, after the frontmatter', () => {
		const text = '---\ntodo: "- [ ] no"\n---\n- [ ] a\n> 1. [x] b\n- - [X] c\n- [link] d\n'
		expect(taskCandidates(text).map((at) => text[at])).toEqual([' ', 'x', 'X'])
		expect(taskCandidates(text).every((at) => text[at - 1] === '[')).toBe(true)
	})
})

describe('locateTask', () => {
	it('ticks the box\'s own line in plain, nested, quoted and callout lists', () => {
		const text = '- [ ] a\n- [x] b\n  - [ ] c\n\n> [!todo] Week\n> - [ ] d\n\n1. [ ] e\n'
		expect(tick(text, 0)).toBe(text.replace('- [ ] a', '- [x] a'))
		expect(tick(text, 1)).toBe(text.replace('- [x] b', '- [ ] b'))
		expect(tick(text, 2)).toBe(text.replace('- [ ] c', '- [x] c'))
		expect(tick(text, 3)).toBe(text.replace('> - [ ] d', '> - [x] d'))
		expect(tick(text, 4)).toBe(text.replace('1. [ ] e', '1. [x] e'))
	})

	it('skips look-alikes in indented code, HTML blocks and fenced code', () => {
		const code = '    - [ ] code\n\n- - [ ] real\n'
		expect(tick(code, 0)).toBe('    - [ ] code\n\n- - [x] real\n')
		const block = '<div>\n- [ ] fake\n</div>\n\n- > - [ ] real\n'
		expect(tick(block, 0)).toBe('<div>\n- [ ] fake\n</div>\n\n- > - [x] real\n')
		const fence = '```\n- [ ] fenced\n```\n\n- [ ] real\n'
		expect(tick(fence, 0)).toBe('```\n- [ ] fenced\n```\n\n- [x] real\n')
	})

	it('follows the rendered order when footnotes move tasks to the end', () => {
		const text = 'See [^a]\n\n[^a]: note\n\n    - [ ] foot\n\n- [ ] body\n'
		const order = states(text)
		expect(order).toHaveLength(2)
		const first = tick(text, 0)
		const second = tick(text, 1)
		expect(states(first)).toEqual([true, false])
		expect(states(second)).toEqual([false, true])
	})

	it('refuses a box it cannot prove and an index out of range', () => {
		expect(locateTask('- [ ] a\n', 1, states)).toBeNull()
		expect(locateTask('- [ ] a\n', 0, () => [false])).toBeNull()
	})

	it('keeps CRLF line ends and tabs', () => {
		expect(tick('- [ ] a\r\n\t- [ ] b\r\n', 1)).toBe('- [ ] a\r\n\t- [x] b\r\n')
	})
})
