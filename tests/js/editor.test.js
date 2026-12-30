// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest'
import { attachmentFolder, attachmentMarkdown, attachmentName, numbered, uploadAttachment } from '../../src/editor/attachments.js'
import { labelEnd } from '../../src/editor/footnote.js'
import { initialLayout, panes } from '../../src/editor/layout.js'
import { headingOptions, linkContext, pageOptions, wikilinkContext, wikilinkOptions } from '../../src/editor/links.js'
import { markdownSupport } from '../../src/editor/setup.js'
import { outline } from '../../src/markdown/outline.js'
import { linkDestination } from '../../src/paths.js'

describe('layouts', () => {
	it('open with the user\'s layout, else editor above preview', () => {
		expect(initialLayout('side', 1280)).toEqual({ layout: 'side', single: false, pane: 'editor' })
		expect(initialLayout('', 1280)).toEqual({ layout: 'above', single: false, pane: 'editor' })
		expect(initialLayout('nonsense', 768)).toEqual({ layout: 'above', single: false, pane: 'editor' })
	})

	it('show one pane at a time on a narrow screen', () => {
		expect(initialLayout('side', 390)).toEqual({ layout: 'side', single: true, pane: 'editor' })
		expect(initialLayout('preview', 767)).toEqual({ layout: 'preview', single: true, pane: 'preview' })
	})

	it('give the panes and their order', () => {
		expect(panes('editor', false)).toMatchObject({ editor: true, preview: false })
		expect(panes('preview', false)).toMatchObject({ editor: false, preview: true })
		expect(panes('side', false)).toEqual({ editor: true, preview: true, direction: 'row', previewFirst: false })
		expect(panes('above', false)).toEqual({ editor: true, preview: true, direction: 'column', previewFirst: false })
		expect(panes('below', false)).toEqual({ editor: true, preview: true, direction: 'column', previewFirst: true })
		expect(panes('side', true, 'preview')).toMatchObject({ editor: false, preview: true })
	})
})

describe('link autocomplete', () => {
	it('knows when a link\'s destination is typed', () => {
		expect(linkContext('see [x](')).toEqual({ typed: '', page: '', hash: null })
		expect(linkContext('see ![x](../No')).toEqual({ typed: '../No', page: '../No', hash: null })
		expect(linkContext('[x](Plan.md#Ste')).toEqual({ typed: 'Plan.md#Ste', page: 'Plan.md', hash: 'Ste' })
		expect(linkContext('[x](#')).toEqual({ typed: '#', page: '', hash: '' })
		expect(linkContext('[x](done) and')).toBeNull()
		expect(linkContext('plain (text')).toBeNull()
	})

	it('offers the other pages as relative links', () => {
		const options = pageOptions(['Home.md', 'Notes/Recipes.md', 'Notes/My page (old).md', 'Projects/Garden/Plan.md'], 'Notes/Recipes.md')
		expect(options.map((o) => o.apply)).toEqual(['../Home.md', 'My%20page%20%28old%29.md', '../Projects/Garden/Plan.md'])
		expect(options[1].detail).toBe('My page (old)')
	})

	it('knows when a wikilink is typed', () => {
		expect(wikilinkContext('see [[')).toEqual({ embed: false, target: '', heading: null })
		expect(wikilinkContext('![[Bed')).toEqual({ embed: true, target: 'Bed', heading: null })
		expect(wikilinkContext('[[Plan#So')).toEqual({ embed: false, target: 'Plan', heading: 'So' })
		expect(wikilinkContext('[[Plan|text')).toBeNull()
		expect(wikilinkContext('[[Plan]] and')).toBeNull()
	})

	it('offers wikilink targets by the shortest text that finds them again', () => {
		const index = { pages: ['Home.md', 'Plan.md', 'Garden/Plan.md', 'Garden/Seeds.md', 'Old/Garden/Plan.md', 'Node.js.md'], images: ['assets/logo.svg'] }
		const files = [...index.pages, ...index.images]
		const from = (page) => wikilinkOptions(files, page, '', index).map((o) => o.apply)
		// From Garden/Seeds.md the bare "Plan" is Garden/Plan.md: the root's needs a path.
		expect(from('Garden/Seeds.md')).toEqual(['Home', '../Plan', 'Plan', 'Old/Garden/Plan', 'Node.js', 'logo.svg'])
		expect(from('Home.md')).toEqual(['Plan', 'Garden/Plan', 'Seeds', 'Old/Garden/Plan', 'Node.js', 'logo.svg'])
		expect(wikilinkOptions(['Plan.md'], 'Home.md', ']]', { pages: ['Plan.md'], images: [] })[0]).toEqual({ label: 'Plan', detail: '', apply: 'Plan]]' })
	})

	it('offers headings by their ids', () => {
		expect(headingOptions([{ text: 'Step one', id: 'step-one' }])).toEqual([{ label: 'step-one', detail: 'Step one', apply: 'step-one' }])
	})

	it('writes destinations that read back as the path', () => {
		const path = 'A b/c (d)/e#f?.md'
		expect(linkDestination(path)).toBe('A%20b/c%20%28d%29/e%23f%3F.md')
		expect(decodeURIComponent(linkDestination(path))).toBe(path)
		expect(linkDestination('Überblick.md')).toBe('Überblick.md')
		// An HTML entity or a URL scheme would change the target.
		expect(linkDestination('a&copy;.pdf')).toBe('a%26copy;.pdf')
		expect(linkDestination('abc:def.md')).toBe('abc%3Adef.md')
	})
})

describe('attachments', () => {
	const now = new Date(2026, 11, 30, 9, 5, 7)

	it('go beside the page', () => {
		expect(attachmentFolder('Notes/Recipes.md')).toBe('Notes/attachments')
		expect(attachmentFolder('Home.md')).toBe('attachments')
	})

	it('name pasted pictures by the time, keep other names', () => {
		expect(attachmentName('image.png', 'image/png', now)).toBe('Pasted image 20261230090507.png')
		expect(attachmentName('', 'image/jpeg', now)).toBe('Pasted image 20261230090507.jpg')
		expect(attachmentName('Plan v2.pdf', 'application/pdf', now)).toBe('Plan v2.pdf')
		expect(attachmentName('a/b\\c.txt', 'text/plain', now)).toBe('a-b-c.txt')
		expect(attachmentName('..', '', now)).toBe('-')
	})

	it('number names that are taken', () => {
		expect(numbered('a.png', 0)).toBe('a.png')
		expect(numbered('a.png', 2)).toBe('a 2.png')
		expect(numbered('README', 1)).toBe('README 1')
	})

	it('link images as images, other files as links', () => {
		expect(attachmentMarkdown('Pasted image 1.png', 'image/png')).toBe('![Pasted image 1.png](attachments/Pasted%20image%201.png)')
		expect(attachmentMarkdown('Plan [v2].pdf', 'application/pdf')).toBe('[Plan v2.pdf](attachments/Plan%20%5Bv2%5D.pdf)')
	})

	it('upload under the first free name, the folder made when missing', async () => {
		const calls = []
		const io = {
			createFolder: async (path) => {
				calls.push(['folder', path])
				throw Object.assign(new Error('exists'), { status: 409 })
			},
			upload: async (path) => {
				calls.push(['upload', path])
				if (!path.endsWith(' 2.pdf')) {
					throw Object.assign(new Error('taken'), { status: 412 })
				}
			},
		}
		const name = await uploadAttachment(io, 'Notes/Recipes.md', { name: 'Plan.pdf', type: 'application/pdf' }, now)
		expect(name).toBe('Plan 2.pdf')
		expect(calls).toEqual([
			['folder', 'Notes/attachments'],
			['upload', 'Notes/attachments/Plan.pdf'],
			['upload', 'Notes/attachments/Plan 1.pdf'],
			['upload', 'Notes/attachments/Plan 2.pdf'],
		])
	})

	it('give up on other errors', async () => {
		const io = {
			createFolder: async () => {
				throw Object.assign(new Error('forbidden'), { status: 403 })
			},
			upload: async () => {},
		}
		await expect(uploadAttachment(io, 'Home.md', { name: 'a.png', type: 'image/png' })).rejects.toThrow('forbidden')
	})
})

describe('the outline while editing', () => {
	it('reads long headings in linear time', () => {
		const line = `# a${' '.repeat(20000)}b`
		const started = performance.now()
		expect(outline(line)[0].text).toBe(`a${' '.repeat(20000)}b`)
		expect(outline('## Title ##')[0].text).toBe('Title')
		expect(outline('## C# ##')[0].text).toBe('C#')
		expect(performance.now() - started).toBeLessThan(50)
	})

	it('lists ATX headings with their lines, not in code or frontmatter', () => {
		const text = '---\ntitle: x\n# not\n---\n# One\ntext\n```\n# code\n```\n## Two ##\n~~~~\n## code\n~~~\n~~~~\n###\n#nope'
		expect(outline(text)).toEqual([
			{ level: 1, text: 'One', line: 5 },
			{ level: 2, text: 'Two', line: 10 },
			{ level: 3, text: '', line: 15 },
		])
	})
})

/** The names of the syntax tree's nodes over a text, in order. */
function nodes(text) {
	const { language } = markdownSupport()
	const names = []
	language.parser.parse(text).iterate({
		enter: (node) => {
			names.push(node.name)
		},
	})
	return names
}

describe('the Markdown language', () => {
	it('parses footnote references and definitions', () => {
		expect(labelEnd('[^1]: x')).toBe(4)
		expect(labelEnd('[^a b]')).toBe(-1)
		const names = nodes('Text[^1] here.\n\n[^1]: The **note**.\n')
		expect(names).toContain('FootnoteReference')
		expect(names).toContain('FootnoteDefinition')
		expect(names).toContain('FootnoteLabel')
		expect(names).toContain('StrongEmphasis')
		expect(names).not.toContain('LinkReference')
	})

	it('parses GFM: tables, task lists, strikethrough, autolinks, and HTML', () => {
		const names = nodes('| a | b |\n| - | - |\n| 1 | 2 |\n\n- [x] done\n\n~~gone~~ https://example.com\n\n<div>html</div>\n')
		for (const name of ['Table', 'TaskMarker', 'Strikethrough', 'URL', 'HTMLBlock']) {
			expect(names).toContain(name)
		}
	})

	it('parses the frontmatter apart from the Markdown', () => {
		const names = nodes('---\ntags: [a]\n---\n# Title\n')
		expect(names).toContain('Frontmatter')
		expect(names).toContain('ATXHeading1')
	})
})
