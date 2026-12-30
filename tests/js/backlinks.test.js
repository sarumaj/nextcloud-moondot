// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest'
import { backlinksTo } from '../../src/backlinks.js'

const index = {
	pages: ['Home.md', 'Plan.md', 'Projects/Garden/Plan.md', 'Projects/Garden/Seeds.md', 'Notes/Plan A.md', 'Notes/Other.md'],
	images: [],
}
const page = (path, content) => ({ path, content })

describe('backlinksTo', () => {
	it('keeps the wikilinks the view finds the page by, from each linking page\'s folder', () => {
		const candidates = [
			page('Projects/Garden/Seeds.md', 'See [[Plan]].'),
			page('Home.md', 'See [[plan|our plan]].'),
			page('Notes/Plan A.md', 'See [[Garden/Plan#Soil]] and ![[Garden/Plan]].'),
		]
		// Seeds' [[Plan]] is the Plan beside it; Home's is the root's.
		expect(backlinksTo('Projects/Garden/Plan.md', candidates, index)).toEqual(['Notes/Plan A.md', 'Projects/Garden/Seeds.md'])
		expect(backlinksTo('Plan.md', candidates, index)).toEqual(['Home.md'])
	})

	it('keeps Markdown links by their path, however written, in tree order, without the page itself', () => {
		const candidates = [
			page('Home.md', '[a](Notes/Plan%20A.md)'),
			page('Projects/Garden/Seeds.md', '[b](../../Notes/Plan&#32;A.md#x) and [c](<../../Notes/Plan A.md/>)'),
			page('Projects/Garden/Plan.md', '[d][ref]\n\n[ref]:\n  /Notes/Plan%20A.md'),
			page('Notes/Plan A.md', '[self](Plan%20A.md)'),
		]
		expect(backlinksTo('Notes/Plan A.md', candidates, index)).toEqual(['Projects/Garden/Plan.md', 'Projects/Garden/Seeds.md', 'Home.md'])
	})

	it('leaves out what is not a link in the view', () => {
		const candidates = [
			page('Home.md', '---\nup: "[[Plan]]"\n---\n`[[Plan]]` \\[[Plan]] [x](Plan.md\n\n    [[Plan]]\n\n```\n[y](Plan.md)\n```\n<!-- [[Plan]] -->'),
			page('Notes/Other.md', '[[[Plan]]](Other.md) ![img](Plan.md) [unused]: Plan.md'),
		]
		expect(backlinksTo('Plan.md', candidates, index)).toEqual([])
	})
})
