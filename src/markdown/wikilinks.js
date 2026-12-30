// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { basename, isPage, linkDestination, pageTitle, parent, resolve } from '../paths.js'
import { escapeAttribute, escapeHtml } from './escape.js'
import { createSlugger } from './slug.js'

/**
 * Obsidian's wikilinks: `[[Page]]`, `[[Page|text]]`, `[[Page#Heading]]`, `[[Page#^block]]`,
 * `[[#Heading]]`, and the embeds `![[image.png]]` (`![[image.png|300]]` sized).
 *
 * A link names a file, not a path: it is found by its name anywhere in the wiki, case ignored,
 * with or without `.md`. A name with a folder (`[[Garden/Plan]]`) matches the paths ending so.
 * When several files match, the one in the page's own folder wins, then the shortest path.
 */

const IMAGE = /\.(?:png|jpe?g|gif|svg|webp|avif|bmp)$/i
const SIZE = /^(\d+)(?:x(\d+))?$/

/**
 * The files links can go to: every page and every image of the wiki (wiki paths).
 *
 * @typedef {object} WikiIndex
 * @property {string[]} pages every page
 * @property {string[]} images every image
 */

/**
 * @typedef {object} Wikilink
 * @property {string} target the file named ('' for the page itself)
 * @property {string|null} heading the heading after `#`, null without one
 * @property {string|null} block the block id after `#^`, null without one
 * @property {string|null} alias the text after `|`, null without one
 */

/**
 * The parts of a wikilink's inside (between `[[` and `]]`).
 *
 * @param {string} inside
 * @return {Wikilink}
 */
export function parseWikilink(inside) {
	// In a table the `|` is written `\|`.
	const text = inside.replace(/\\\|/g, '|')
	const bar = text.indexOf('|')
	const link = bar < 0 ? text : text.slice(0, bar)
	const alias = bar < 0 ? null : text.slice(bar + 1).trim()
	const hash = link.indexOf('#')
	const target = (hash < 0 ? link : link.slice(0, hash)).trim()
	// Obsidian's `#A#B` is the heading B below A: the last one is linked.
	const anchor = hash < 0 ? null : link.slice(hash + 1).split('#').pop().trim()
	return {
		target,
		heading: anchor && !anchor.startsWith('^') ? anchor : null,
		block: anchor?.startsWith('^') ? anchor.slice(1) : null,
		alias: alias === '' ? null : alias,
	}
}

/**
 * The wiki path a wikilink's target names, or null when no file has that name.
 *
 * @param {string} target the target as written (`Plan`, `Garden/Plan.md`, `photo.png`)
 * @param {string} from the page the link is in
 * @param {WikiIndex} index
 * @return {string|null}
 */
export function resolveWikilink(target, from, index) {
	if (target === '') {
		return from
	}
	const lookup = lookupOf(index)
	if (/^\.\.?\//.test(target)) {
		const path = resolve(from, target)
		if (path === null) {
			return null
		}
		for (const wanted of isPage(path) ? [path] : [path, `${path}.md`, `${path}.markdown`]) {
			const lower = wanted.toLowerCase()
			const hit = (lookup.get(basename(lower)) ?? []).find((file) => file.toLowerCase() === lower)
			if (hit) {
				return hit
			}
		}
		return null
	}
	const name = target.replace(/^\/+/, '').toLowerCase()
	// `Node.js` may be the page `Node.js.md`: the page's extensions are always tried.
	const names = isPage(name) ? [name] : [name, `${name}.md`, `${name}.markdown`]
	const matches = names.flatMap((n) => (lookup.get(basename(n)) ?? [])
		.filter((file) => {
			const lower = file.toLowerCase()
			return lower === n || lower.endsWith(`/${n}`)
		}))
	const folder = parent(from)
	const depth = (path) => path.split('/').length
	matches.sort((a, b) => Number(parent(b) === folder) - Number(parent(a) === folder)
		|| depth(a) - depth(b)
		|| a.length - b.length
		|| (a < b ? -1 : a > b ? 1 : 0))
	return matches[0] ?? null
}

const lookups = new WeakMap()

/**
 * The index's files by their lower-case names, built once per index.
 *
 * @param {WikiIndex} index
 * @return {Map<string, string[]>}
 */
function lookupOf(index) {
	let lookup = lookups.get(index)
	if (lookup === undefined) {
		lookup = new Map()
		for (const file of [...index.pages, ...index.images]) {
			const key = basename(file).toLowerCase()
			const files = lookup.get(key)
			if (files) {
				files.push(file)
			} else {
				lookup.set(key, [file])
			}
		}
		lookups.set(index, lookup)
	}
	return lookup
}

/** Whether a target ends in a file extension (`photo.png`, `notes.md`; not `Version 1.2`). */
function hasExtension(target) {
	return /\.[a-z][a-z0-9]{0,4}$/i.test(target)
}

/**
 * Where a page a wikilink names but nobody wrote yet would go: beside the page linking to it,
 * or from the wiki root when the target names folders; null when it would leave the wiki.
 *
 * @param {string} target
 * @param {string} from
 * @return {string|null}
 */
export function newPagePath(target, from) {
	const name = isPage(target) ? target : `${target}.md`
	return resolve(from, name.includes('/') && !name.startsWith('.') ? `/${name}` : name)
}

/**
 * The text a wikilink shows: its alias, else the target's name (a page without `.md`), with
 * the heading after ` > ` as Obsidian.
 *
 * @param {Wikilink} link
 */
export function wikilinkText(link) {
	if (link.alias !== null) {
		return link.alias
	}
	const name = link.target === '' ? '' : isPage(link.target) ? pageTitle(basename(link.target)) : link.target
	const anchor = link.heading ?? (link.block === null ? null : `^${link.block}`)
	if (anchor === null) {
		return name
	}
	return name === '' ? anchor : `${name} > ${anchor}`
}

/**
 * The marked extension for wikilinks and embeds. Links come out as ordinary links and images
 * from the wiki root (`/Projects/Plan.md#heading`), which render.js then turns into the app's
 * links (`data-page`) and WebDAV URLs as any other. A link to no file is `moondot-wikilink--new`
 * (the view offers to create the page); an embedded page is a link for now.
 *
 * @param {object} options
 * @param {string} options.path the page being rendered
 * @param {WikiIndex|null} options.index the wiki's files; null while not known (links are then
 *   taken as written, from the page's folder, and never marked new)
 * @return {import('marked').MarkedExtension}
 */
export function wikilinks({ path, index }) {
	return {
		extensions: [{
			name: 'wikilink',
			level: 'inline',
			start(src) {
				const at = src.indexOf('[[')
				return at < 0 ? undefined : (at > 0 && src[at - 1] === '!' ? at - 1 : at)
			},
			tokenizer(src) {
				const match = /^(!?)\[\[([^[\]\n]+)\]\]/.exec(src)
				// Inside a link's text, or as one (`[[x]](url)`), the brackets are the link's.
				if (!match || this.lexer.state.inLink || src[match[0].length] === '(') {
					return undefined
				}
				return { type: 'wikilink', raw: match[0], embed: match[1] === '!', link: parseWikilink(match[2]) }
			},
			renderer({ embed, link }) {
				const found = index === null ? null : resolveWikilink(link.target, path, index)
				// As written, from the page's folder: while the index is not known, and for files
				// it does not list (neither pages nor images).
				const written = link.target === '' ? path : resolve(path, hasExtension(link.target) ? link.target : `${link.target}.md`)
				if (embed && IMAGE.test(found ?? link.target)) {
					return image(found ?? written, link)
				}
				const text = escapeHtml(wikilinkText(link))
				if (found === null && index !== null && !(hasExtension(link.target) && !isPage(link.target))) {
					const target = newPagePath(link.target, path)
					if (target === null) {
						return `<span class="moondot-wikilink">${text}</span>`
					}
					return `<a href="/${escapeAttribute(linkDestination(target))}" class="moondot-wikilink moondot-wikilink--new">${text}</a>`
				}
				const known = found ?? written
				if (known === null) {
					return `<span class="moondot-wikilink">${text}</span>`
				}
				const anchor = link.heading === null || !isPage(known) ? '' : `#${createSlugger()(link.heading)}`
				const href = known === path && anchor !== '' ? anchor : `/${linkDestination(known)}${anchor}`
				const cls = embed ? 'moondot-wikilink moondot-embed' : 'moondot-wikilink'
				return `<a href="${escapeAttribute(href)}" class="${cls}">${text}</a>`
			},
		}],
	}
}

/**
 * An embedded image; `|300` or `|300x200` sizes it, other text after `|` is its description.
 *
 * @param {string|null} file
 * @param {Wikilink} link
 */
function image(file, link) {
	const size = link.alias === null ? null : SIZE.exec(link.alias)
	const alt = size || link.alias === null ? basename(link.target) : link.alias
	const width = size ? ` width="${size[1]}"` : ''
	const height = size?.[2] ? ` height="${size[2]}"` : ''
	const src = file === null ? '' : `/${linkDestination(file)}`
	return `<img src="${escapeAttribute(src)}" alt="${escapeAttribute(alt)}"${width}${height} class="moondot-embed">`
}
