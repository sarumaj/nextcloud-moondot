// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { splitFrontmatter } from '../frontmatter/split.js'

/**
 * Ticking the task lists' boxes in the view: which character of the page's text a rendered box
 * stands for. A line scan cannot tell (a list in indented code or an HTML block looks like a
 * task, footnotes are rendered at the end), so it only proposes candidates, and each is proven
 * by rendering: the text with that candidate flipped must render with exactly the clicked box
 * flipped. A box no candidate proves cannot be ticked.
 */

/** `[ ]`, `[x]` or `[X]` after a list marker and a space, anywhere on a line (also in quotes). */
const CANDIDATE = /(?:^|[\s>])(?:[-*+]|\d{1,9}[.)])[ \t]+\[([ xX])\]/dg

/**
 * The offsets of the characters between the brackets of what may be tasks, in order; the
 * frontmatter has none.
 *
 * @param {string} text the page, with its frontmatter
 * @return {number[]}
 */
export function taskCandidates(text) {
	const split = splitFrontmatter(text)
	const start = split ? split.open.length + split.yaml.length + split.close.length : 0
	const body = text.slice(start)
	return [...body.matchAll(CANDIDATE)].map((match) => start + match.indices[1][0])
}

/**
 * The states of the task boxes of rendered HTML (markdown/render.js marks marked's own boxes
 * `moondot-task`, an author's HTML cannot), in order.
 *
 * @param {string} html
 * @return {boolean[]}
 */
export function taskStates(html) {
	const div = document.createElement('div')
	div.innerHTML = html
	return [...div.querySelectorAll('input.moondot-task')].map((box) => box.hasAttribute('checked'))
}

/**
 * The text with the task character at `at` ticked or not.
 *
 * @param {string} text
 * @param {number} at
 * @param {boolean} checked
 */
export function setTaskAt(text, at, checked) {
	return text.slice(0, at) + (checked ? 'x' : ' ') + text.slice(at + 1)
}

/**
 * The offset of the task character the `box`-th rendered box stands for, or null when no
 * candidate is proven to be it. Candidates are tried from the box's own ordinal outwards, so
 * a page whose tasks the scan reads right needs one extra rendering.
 *
 * @param {string} text the page
 * @param {number} box the box's index among the rendered task boxes
 * @param {(text: string) => boolean[]} states the task boxes' states of a text as rendered
 * @return {number|null}
 */
export function locateTask(text, box, states) {
	const before = states(text)
	if (box < 0 || box >= before.length) {
		return null
	}
	const candidates = taskCandidates(text)
	const order = candidates.map((at, i) => ({ at, distance: Math.abs(i - box) })).sort((a, b) => a.distance - b.distance)
	for (const { at } of order) {
		const after = states(setTaskAt(text, at, text[at] === ' '))
		if (after.length === before.length && after.every((state, i) => (state !== before[i]) === (i === box))) {
			return at
		}
	}
	return null
}
