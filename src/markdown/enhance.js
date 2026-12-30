// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * What a rendered page gets after it is in the DOM: highlighted code (highlight.js), math
 * (KaTeX) and Mermaid diagrams, each loaded when a page first needs it. Diagrams are cached by
 * theme and source, formulas by source, so a re-render (the preview while typing) draws only
 * what changed.
 */

let highlighter = null
let mermaidModule = null
const diagrams = new Map()
let counter = 0
/** @type {Promise<import('katex')>|null} */
let katexLoading = null
/** KaTeX's HTML by display mode and source (null: the formula has an error, with its message). */
const formulas = new Map()
const FORMULA_CACHE = 500

/** Whether Nextcloud shows its dark theme (from the page's background, as themes vary). */
export function isDark() {
	const color = getComputedStyle(document.body).getPropertyValue('--color-main-background').trim()
	const match = /^#([0-9a-f]{6})$/i.exec(color)
	if (!match) {
		return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
	}
	const value = parseInt(match[1], 16)
	const luminance = (0.299 * (value >> 16) + 0.587 * ((value >> 8) & 255) + 0.114 * (value & 255)) / 255
	return luminance < 0.5
}

/** @param {HTMLElement} root */
export async function highlightCode(root) {
	const blocks = [...root.querySelectorAll('pre > code:not(.hljs)')]
	if (blocks.length === 0) {
		return
	}
	highlighter ??= (await import('highlight.js/lib/common')).default
	for (const block of blocks) {
		const language = /language-([\w+#-]+)/.exec(block.className)?.[1]
		const code = block.textContent ?? ''
		const result = language && highlighter.getLanguage(language)
			? highlighter.highlight(code, { language, ignoreIllegals: true })
			: highlighter.highlightAuto(code)
		block.innerHTML = result.value
		block.classList.add('hljs')
	}
}

/**
 * KaTeX's script and style sheet (with its fonts beside it): the style sheet is added to the
 * document once, when the first formula is drawn.
 */
function loadKatex() {
	katexLoading ??= Promise.all([
		import('katex'),
		import('katex/dist/katex.min.css?inline'),
	]).then(([katex, css]) => {
		const style = document.createElement('style')
		style.dataset.moondot = 'katex'
		style.textContent = css.default
		document.head.append(style)
		return katex.default
	}).catch((error) => {
		katexLoading = null
		throw error
	})
	return katexLoading
}

/**
 * Draws the formulas of markdown/math.js's placeholders with KaTeX. KaTeX trusts no command
 * that makes links, classes or styles of the page's choosing (`trust: false`) and no box wider
 * or taller than 20em (`maxSize`, against a page that covers the app); a formula it
 * cannot read keeps its source, marked as an error with KaTeX's message as its title. The
 * formulas take the text's colour, so a theme switch needs no redraw.
 *
 * @param {HTMLElement} root
 */
export async function renderMath(root) {
	const blocks = [...root.querySelectorAll('.moondot-math[data-tex]:not([data-drawn])')]
	if (blocks.length === 0) {
		return
	}
	let katex
	try {
		katex = await loadKatex()
	} catch {
		return
	}
	for (const block of blocks) {
		const tex = safeDecode(block.dataset.tex ?? '')
		const displayMode = block.classList.contains('moondot-math--display')
		const key = `${displayMode}\n${tex}`
		let drawn = formulas.get(key)
		if (drawn === undefined) {
			try {
				drawn = { html: katex.renderToString(tex, { displayMode, throwOnError: true, trust: false, strict: 'ignore', maxSize: 20, output: 'htmlAndMathml' }) }
			} catch (error) {
				drawn = { html: null, error: error instanceof Error ? error.message : String(error) }
			}
			if (formulas.size >= FORMULA_CACHE) {
				formulas.delete(formulas.keys().next().value)
			}
			formulas.set(key, drawn)
		}
		if (drawn.html === null) {
			block.classList.add('moondot-math--error')
			block.title = drawn.error
		} else {
			block.innerHTML = drawn.html
		}
		block.dataset.drawn = ''
	}
}

/** @param {string} s */
function safeDecode(s) {
	try {
		return decodeURIComponent(s)
	} catch {
		return s
	}
}

/** @param {HTMLElement} root */
export async function renderDiagrams(root) {
	const blocks = [...root.querySelectorAll('.moondot-mermaid[data-source]')]
	if (blocks.length === 0) {
		return
	}
	if (!mermaidModule) {
		mermaidModule = (await import('mermaid')).default
	}
	const theme = isDark() ? 'dark' : 'default'
	mermaidModule.initialize({ startOnLoad: false, securityLevel: 'strict', theme, suppressErrorRendering: true })
	for (const block of blocks) {
		const source = decodeURIComponent(block.dataset.source ?? '')
		const key = `${theme}\n${source}`
		if (block.dataset.drawn === key) {
			continue
		}
		let svg = diagrams.get(key)
		if (svg === undefined) {
			try {
				svg = (await mermaidModule.render(`moondot-mermaid-${++counter}`, source)).svg
			} catch {
				svg = null
			}
			diagrams.set(key, svg)
		}
		if (svg === null) {
			block.textContent = source
			block.classList.add('moondot-mermaid--error')
		} else {
			block.innerHTML = svg
			block.classList.remove('moondot-mermaid--error')
		}
		block.dataset.drawn = key
	}
}

const svgUrls = new WeakMap()

/**
 * SVG images of the wiki. Nextcloud's WebDAV serves SVG as text/plain (against scripts in SVG
 * opened as a page), which an <img> does not draw: they are fetched and shown from a Blob of the
 * right type. An <img> never runs an SVG's scripts. The Blob URLs of the root's last call are freed.
 *
 * @param {HTMLElement} root
 */
export async function loadSvgImages(root) {
	const previous = svgUrls.get(root) ?? []
	const urls = []
	svgUrls.set(root, urls)
	const images = [...root.querySelectorAll('img[src]:not([data-svg-loaded])')]
		.filter((img) => /\.svg(?:$|[?#])/i.test(new URL(img.src, window.location.href).pathname))
	await Promise.all(images.map(async (img) => {
		img.dataset.svgLoaded = ''
		try {
			const response = await fetch(img.src, { credentials: 'same-origin' })
			if (!response.ok) {
				return
			}
			const blob = new Blob([await response.arrayBuffer()], { type: 'image/svg+xml' })
			const url = URL.createObjectURL(blob)
			urls.push(url)
			img.src = url
		} catch {
			// The <img> keeps its broken source, as any missing image.
		}
	}))
	for (const url of previous) {
		URL.revokeObjectURL(url)
	}
}

/** Frees the Blob URLs of a root's SVG images (when it goes away). @param {HTMLElement} root */
export function freeSvgImages(root) {
	for (const url of svgUrls.get(root) ?? []) {
		URL.revokeObjectURL(url)
	}
	svgUrls.delete(root)
}
