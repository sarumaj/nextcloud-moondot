// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap, indentLess, indentMore } from '@codemirror/commands'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { yamlFrontmatter } from '@codemirror/lang-yaml'
import { bracketMatching, indentOnInput, indentUnit } from '@codemirror/language'
import { languages } from '@codemirror/language-data'
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search'
import { EditorState, Prec } from '@codemirror/state'
import { drawSelection, dropCursor, EditorView, highlightActiveLine, keymap, placeholder } from '@codemirror/view'
import { Footnotes, LinkText } from './footnote.js'
import { linkCompletions } from './links.js'
import { nextcloudTheme } from './theme.js'

/**
 * The Markdown language of the editor: GFM (tables, task lists, strikethrough, autolinks),
 * HTML, footnotes, fenced code in its own language (loaded when a page first uses it) and
 * the frontmatter as YAML.
 */
export function markdownSupport() {
	const content = markdown({ base: markdownLanguage, codeLanguages: languages, extensions: [Footnotes, LinkText] })
	return yamlFrontmatter({ content })
}

const LIST_ITEM = /^\s*(?:[-*+]|\d+[.)])\s/

/** Tab and Shift+Tab indent list items; elsewhere Tab leaves the editor, as in a form. */
function listIndent(command) {
	return (view) => {
		const { state } = view
		const inList = state.selection.ranges.every((range) => LIST_ITEM.test(state.doc.lineAt(range.from).text))
		return inList ? command(view) : false
	}
}

/**
 * The editor's extensions.
 *
 * @param {object} options
 * @param {boolean} options.readOnly
 * @param {string} options.placeholderText
 * @param {object} options.links what link autocomplete needs (links.js)
 * @param {import('@codemirror/state').KeyBinding[]} options.keys the page's own keys (save, bold, ...)
 * @param {() => boolean} options.onEscape Escape when nothing of the editor's own (the
 *   autocomplete, the search) takes it
 * @param {(update: import('@codemirror/view').ViewUpdate) => void} options.onUpdate
 * @param {object} options.handlers DOM event handlers (paste, drop)
 */
export function extensions({ readOnly, placeholderText, links, keys, onEscape, onUpdate, handlers }) {
	return [
		history(),
		drawSelection(),
		dropCursor(),
		indentOnInput(),
		bracketMatching(),
		closeBrackets(),
		highlightActiveLine(),
		highlightSelectionMatches(),
		search({ top: true }),
		autocompletion({ override: [linkCompletions(links)], icons: false }),
		EditorView.lineWrapping,
		EditorState.tabSize.of(4),
		indentUnit.of('    '),
		markdownSupport(),
		nextcloudTheme,
		placeholder(placeholderText),
		EditorState.readOnly.of(readOnly),
		EditorView.editable.of(!readOnly),
		EditorView.contentAttributes.of({ 'aria-label': placeholderText, spellcheck: 'true' }),
		Prec.high(keymap.of(keys)),
		keymap.of([
			...closeBracketsKeymap,
			...completionKeymap,
			{ key: 'Tab', run: listIndent(indentMore) },
			{ key: 'Shift-Tab', run: listIndent(indentLess) },
			...searchKeymap,
			...historyKeymap,
			...defaultKeymap,
		]),
		Prec.lowest(keymap.of([{ key: 'Escape', run: onEscape }])),
		EditorView.updateListener.of(onUpdate),
		EditorView.domEventHandlers(handlers),
	]
}
