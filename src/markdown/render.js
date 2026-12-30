// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import DOMPurify from 'dompurify'
import { Marked } from 'marked'
import markedFootnote from 'marked-footnote'
import { bodyOf } from '../frontmatter/split.js'
import { isPage, resolve } from '../paths.js'
import { calloutOf, defaultTitle } from './callouts.js'
import { createSlugger } from './slug.js'

/** Tags a page may not bring into the app's page. */
const FORBID_TAGS = ['style', 'form', 'button', 'textarea', 'select', 'option', 'iframe', 'frame', 'object', 'embed', 'link', 'meta', 'base', 'dialog', 'template']
/** The ids of footnotes and their references (marked-footnote's), kept on links and items. */
const FOOTNOTE_ID = /^footnote-(?:ref-)?[^\s]+$/
const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i

/**
 * @typedef {object} Heading
 * @property {number} level 1 to 6
 * @property {string} text the heading's text
 * @property {string} id its id in the page
 */

/**
 * Renders a page's Markdown (without its frontmatter) to safe HTML.
 *
 * - GFM (tables, task lists, strikethrough, autolinks) and footnotes (`[^1]`), no line
 *   breaks on single newlines;
 * - headings get ids from one slugger, also returned for the table of contents;
 * - Obsidian's callouts (`> [!type]+ Title`) become `.moondot-callout` boxes, foldable ones
 *   `<details>`; other blockquotes stay quotes;
 * - ```mermaid fences become placeholders (`.moondot-mermaid[data-source]`, URI-encoded) and other fences
 *   `<pre><code class="language-x">`, highlighted later (highlight.js is loaded on demand);
 * - relative images become WebDAV URLs of the wiki's files; relative links to pages get
 *   `data-page` (the app opens them), to other files `data-file` and the WebDAV URL; external
 *   links open in a new tab;
 * - DOMPurify with the HTML profile, without styles, forms and frames, and ids only on
 *   headings and footnotes (`footnote-…`).
 *
 * @param {string} text the page, with or without frontmatter
 * @param {object} options
 * @param {string} options.path the page's wiki path (links and images resolve from its folder)
 * @param {(path: string) => string} options.fileUrl the URL of a wiki file (WebDAV)
 * @param {(path: string) => string} options.pageUrl the app's URL of a page
 * @param {string} [options.footnotes] the footnotes' heading (for screen readers)
 * @return {{html: string, headings: Heading[]}}
 */
export function renderMarkdown(text, { path, fileUrl, pageUrl, footnotes = 'Footnotes' }) {
	const slug = createSlugger()
	/** @type {Heading[]} */
	const headings = []
	const marked = new Marked({ gfm: true, breaks: false })
	marked.use(markedFootnote({ description: footnotes }))
	marked.use({
		renderer: {
			heading({ tokens, depth }) {
				const inner = this.parser.parseInline(tokens)
				const plain = plainText(inner)
				const id = slug(plain)
				headings.push({ level: depth, text: plain, id })
				return `<h${depth} id="${id}">${inner}</h${depth}>\n`
			},
			blockquote(token) {
				const callout = calloutOf(token)
				if (callout === null) {
					return `<blockquote>\n${this.parser.parse(token.tokens)}</blockquote>\n`
				}
				return renderCallout(callout, this.parser)
			},
			code({ text: code, lang }) {
				const language = (lang ?? '').trim().split(/\s+/)[0].toLowerCase()
				if (language === 'mermaid') {
					// Encoded: DOMPurify drops attributes holding "-->", which diagrams use.
					return `<div class="moondot-mermaid" data-source="${encodeURIComponent(code)}"></div>\n`
				}
				const cls = language ? ` class="language-${escapeAttribute(language)}"` : ''
				return `<pre><code${cls}>${escapeHtml(code)}</code></pre>\n`
			},
		},
	})
	const raw = marked.parse(bodyOf(text), { async: false })
	const html = sanitize(raw, { path, fileUrl, pageUrl })
	return { html, headings }
}

/**
 * @param {import('./callouts.js').Callout} callout
 * @param {import('marked').Parser} parser
 */
function renderCallout({ type, kind, fold, title, body, rest }, parser) {
	const heading = title.length > 0 ? parser.parseInline(title) : escapeHtml(defaultTitle(type))
	let content = body.length > 0 ? `<p>${parser.parseInline(body)}</p>\n` : ''
	content += parser.parse(rest)
	const attributes = `class="moondot-callout moondot-callout--${kind}" data-callout="${escapeAttribute(type)}"`
	const inner = content === '' ? '' : `<div class="moondot-callout__content">\n${content}</div>\n`
	if (fold === '') {
		return `<div ${attributes}>\n<div class="moondot-callout__title">${heading}</div>\n${inner}</div>\n`
	}
	const open = fold === '+' ? ' open' : ''
	return `<details ${attributes}${open}>\n<summary class="moondot-callout__title">${heading}</summary>\n${inner}</details>\n`
}

/**
 * @param {string} raw
 * @param {{path: string, fileUrl: (p: string) => string, pageUrl: (p: string) => string}} context
 */
function sanitize(raw, { path, fileUrl, pageUrl }) {
	const purify = DOMPurify()
	purify.addHook('uponSanitizeElement', (node, data) => {
		// The task lists' check boxes stay (disabled), no other input.
		if (data.tagName === 'input' && !(node.getAttribute('type') === 'checkbox' && node.hasAttribute('disabled'))) {
			node.remove()
		}
	})
	purify.addHook('afterSanitizeAttributes', (node) => {
		if (node.hasAttribute('id') && !/^H[1-6]$/.test(node.tagName) && !(/^(?:A|LI)$/.test(node.tagName) && FOOTNOTE_ID.test(node.getAttribute('id')))) {
			node.removeAttribute('id')
		}
		node.removeAttribute('name')
		if (node.tagName === 'IMG') {
			rewriteImage(node, path, fileUrl)
		} else if (node.tagName === 'A') {
			rewriteLink(node, path, fileUrl, pageUrl)
		}
	})
	return purify.sanitize(raw, {
		USE_PROFILES: { html: true },
		FORBID_TAGS,
		FORBID_ATTR: ['style'],
		ADD_ATTR: ['target'],
	})
}

/**
 * @param {Element} img
 */
function rewriteImage(img, pagePath, fileUrl) {
	const src = img.getAttribute('src') ?? ''
	img.setAttribute('loading', 'lazy')
	if (src === '' || EXTERNAL.test(src) || src.startsWith('#')) {
		return
	}
	const { pathPart, rest } = splitUrl(src)
	const target = resolve(pagePath, safeDecode(pathPart))
	if (target === null) {
		img.removeAttribute('src')
		return
	}
	img.setAttribute('src', fileUrl(target) + rest)
}

/**
 * @param {Element} a
 */
function rewriteLink(a, pagePath, fileUrl, pageUrl) {
	const href = a.getAttribute('href') ?? ''
	if (href === '' || href.startsWith('#')) {
		return
	}
	if (EXTERNAL.test(href)) {
		if (/^(?:https?:|\/\/)/i.test(href)) {
			a.setAttribute('target', '_blank')
			a.setAttribute('rel', 'noopener noreferrer')
		}
		return
	}
	const { pathPart, rest } = splitUrl(href)
	const target = resolve(pagePath, safeDecode(pathPart))
	if (target === null) {
		a.removeAttribute('href')
		return
	}
	if (isPage(target)) {
		a.setAttribute('href', pageUrl(target) + rest)
		a.setAttribute('data-page', target)
		if (rest.startsWith('#')) {
			a.setAttribute('data-heading', rest.slice(1))
		}
	} else {
		a.setAttribute('href', fileUrl(target))
		a.setAttribute('data-file', target)
		a.setAttribute('target', '_blank')
		a.setAttribute('rel', 'noopener noreferrer')
	}
}

/** @param {string} url */
function splitUrl(url) {
	const cut = url.search(/[?#]/)
	return cut < 0 ? { pathPart: url, rest: '' } : { pathPart: url.slice(0, cut), rest: url.slice(cut) }
}

/** @param {string} s */
function safeDecode(s) {
	try {
		return decodeURIComponent(s)
	} catch {
		return s
	}
}

/**
 * The text of rendered inline HTML.
 *
 * @param {string} html
 */
function plainText(html) {
	const div = document.createElement('div')
	div.innerHTML = DOMPurify.sanitize(html)
	return div.textContent ?? ''
}

/** @param {string} s */
export function escapeHtml(s) {
	return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/** @param {string} s */
function escapeAttribute(s) {
	return escapeHtml(s).replace(/"/g, '&quot;')
}

/**
 * The headings the table of contents shows (h1 to h3).
 *
 * @param {Heading[]} headings
 */
export function tableOfContents(headings) {
	return headings.filter((h) => h.level <= 3)
}

/**
 * The rendered page without its first heading when that is an h1 saying the page's title (the
 * file name) in plain text, which the view shows above the content already: a page that starts
 * with `# Its name` would show the name twice. The dropped heading's id is returned, for the
 * title to carry, so that links to it still lead somewhere. A heading with markup (a link,
 * emphasis, code) is kept.
 *
 * @param {{html: string, headings: Heading[]}} rendered
 * @param {string} title
 * @return {{html: string, headings: Heading[], titleId?: string}}
 */
export function withoutTitleHeading(rendered, title) {
	const first = rendered.headings[0]
	const normal = (text) => text.trim().replace(/\s+/g, ' ').toLowerCase()
	const leading = /^\s*<h1\b[^>]*>([^<]*)<\/h1>\s*/
	if (!first || first.level !== 1 || normal(first.text) !== normal(title) || !leading.test(rendered.html)) {
		return rendered
	}
	return { html: rendered.html.replace(leading, ''), headings: rendered.headings.slice(1), titleId: first.id }
}
