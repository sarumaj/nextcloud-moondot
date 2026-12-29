// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { EditorView } from '@codemirror/view'
import { tags } from '@lezer/highlight'

/**
 * The editor in Nextcloud's colours: every colour is one of the theme's CSS variables (or a
 * variable of the app's that falls back to one, in styles.css), so the editor follows the
 * light and dark theme, also when it switches while editing.
 */
export const theme = EditorView.theme({
	'&': {
		height: '100%',
		color: 'var(--color-main-text)',
		backgroundColor: 'var(--color-main-background)',
		fontSize: 'var(--default-font-size, 15px)',
	},
	'&.cm-focused': { outline: 'none' },
	'.cm-scroller': {
		fontFamily: 'var(--font-face-monospace, ui-monospace, monospace)',
		lineHeight: '1.6',
	},
	'.cm-content': { padding: '16px 0', caretColor: 'var(--color-main-text)' },
	'.cm-line': { padding: '0 16px' },
	'.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--color-main-text)' },
	'&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, ::selection': {
		backgroundColor: 'var(--moondot-selection) !important',
	},
	'.cm-activeLine': { backgroundColor: 'var(--color-background-hover)' },
	'.cm-gutters': {
		color: 'var(--color-text-maxcontrast)',
		backgroundColor: 'var(--color-main-background)',
		border: 'none',
	},
	'.cm-searchMatch': { backgroundColor: 'var(--moondot-match)' },
	'.cm-searchMatch.cm-searchMatch-selected': { backgroundColor: 'var(--moondot-match-current)' },
	'.cm-matchingBracket, .cm-nonmatchingBracket': {
		backgroundColor: 'var(--color-background-dark)',
		outline: '1px solid var(--color-border-dark)',
	},
	'.cm-panels': {
		color: 'var(--color-main-text)',
		backgroundColor: 'var(--color-main-background)',
	},
	'.cm-panels.cm-panels-top': { borderBottom: '1px solid var(--color-border)' },
	'.cm-panels.cm-panels-bottom': { borderTop: '1px solid var(--color-border)' },
	'.cm-panel input, .cm-panel button, .cm-panel label': { fontSize: 'inherit' },
	'.cm-tooltip': {
		color: 'var(--color-main-text)',
		backgroundColor: 'var(--color-main-background)',
		border: '1px solid var(--color-border)',
		borderRadius: 'var(--border-radius, 4px)',
		boxShadow: '0 1px 10px var(--color-box-shadow)',
	},
	'.cm-tooltip-autocomplete > ul > li': { padding: '2px 8px' },
	'.cm-tooltip-autocomplete > ul > li[aria-selected]': {
		color: 'var(--color-main-text)',
		backgroundColor: 'var(--color-primary-element-light)',
	},
	'.cm-completionDetail': { color: 'var(--color-text-maxcontrast)', fontStyle: 'normal' },
})

/**
 * Markdown and the code in it. Headings are larger and bold, emphasis is emphasised, the
 * markup (`#`, `*`, `[`, `` ` ``) is quieter than the text.
 */
export const highlightStyle = HighlightStyle.define([
	{ tag: tags.heading1, fontWeight: 'bold', fontSize: '1.4em', color: 'var(--moondot-hl-heading)' },
	{ tag: tags.heading2, fontWeight: 'bold', fontSize: '1.25em', color: 'var(--moondot-hl-heading)' },
	{ tag: tags.heading3, fontWeight: 'bold', fontSize: '1.1em', color: 'var(--moondot-hl-heading)' },
	{ tag: [tags.heading4, tags.heading5, tags.heading6], fontWeight: 'bold', color: 'var(--moondot-hl-heading)' },
	{ tag: tags.emphasis, fontStyle: 'italic' },
	{ tag: tags.strong, fontWeight: 'bold' },
	{ tag: tags.strikethrough, textDecoration: 'line-through' },
	// One rule per tag: a later rule of the same tag would replace the earlier one.
	{ tag: tags.link, color: 'var(--moondot-hl-link)', textDecoration: 'underline' },
	{ tag: tags.url, color: 'var(--moondot-hl-link)' },
	{ tag: tags.labelName, color: 'var(--moondot-hl-link)' },
	{ tag: tags.quote, color: 'var(--moondot-hl-quote)', fontStyle: 'italic' },
	{ tag: tags.monospace, color: 'var(--moondot-hl-code)', backgroundColor: 'var(--color-background-dark)' },
	{ tag: [tags.processingInstruction, tags.contentSeparator], color: 'var(--moondot-hl-mark)' },
	{ tag: tags.list, color: 'var(--moondot-hl-mark)' },
	{ tag: tags.atom, color: 'var(--moondot-hl-atom)' },
	// Code in its own language, HTML and the frontmatter's YAML.
	{ tag: [tags.keyword, tags.modifier, tags.controlKeyword, tags.operatorKeyword], color: 'var(--moondot-hl-keyword)' },
	{ tag: [tags.string, tags.special(tags.string), tags.regexp], color: 'var(--moondot-hl-string)' },
	{ tag: [tags.number, tags.bool, tags.null], color: 'var(--moondot-hl-atom)' },
	{ tag: [tags.comment, tags.blockComment, tags.lineComment, tags.meta], color: 'var(--moondot-hl-comment)', fontStyle: 'italic' },
	{ tag: [tags.typeName, tags.className, tags.namespace], color: 'var(--moondot-hl-type)' },
	{ tag: [tags.function(tags.variableName), tags.function(tags.propertyName), tags.definition(tags.variableName)], color: 'var(--moondot-hl-function)' },
	{ tag: [tags.propertyName, tags.attributeName], color: 'var(--moondot-hl-property)' },
	{ tag: [tags.tagName, tags.angleBracket], color: 'var(--moondot-hl-keyword)' },
	{ tag: tags.attributeValue, color: 'var(--moondot-hl-string)' },
	{ tag: tags.invalid, color: 'var(--color-error-text, var(--color-error))' },
])

/** The theme and the highlighting together. */
export const nextcloudTheme = [theme, syntaxHighlighting(highlightStyle)]
