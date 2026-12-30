<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import { EditorSelection, EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { extensions } from '../../editor/setup.js'

/**
 * CodeMirror 6 with the wiki's Markdown (editor/setup.js). The text is given once
 * (`initial`); every change is emitted as `change` with the whole text. The parent applies
 * the formatting bar, the conflict's reload and the uploads through the exposed methods,
 * each as one transaction (one undo step).
 */
const props = defineProps({
	initial: { type: String, required: true },
	readOnly: { type: Boolean, default: false },
	label: { type: String, required: true },
	links: { type: Object, required: true },
	keys: { type: Array, default: () => [] },
	onEscape: { type: Function, default: () => false },
	onFiles: { type: Function, default: null },
})
const emit = defineEmits(['change'])
const host = ref(null)
/** @type {EditorView|null} */
let view = null

/**
 * The files of a paste or a drop, given to `onFiles` with the position they go to.
 *
 * @param {DataTransfer|null} data
 * @param {number} pos
 */
function files(data, pos) {
	const list = [...(data?.files ?? [])]
	if (list.length === 0 || !props.onFiles || props.readOnly) {
		return false
	}
	props.onFiles(list, pos)
	return true
}

onMounted(() => {
	view = new EditorView({
		parent: host.value,
		state: EditorState.create({
			doc: props.initial,
			extensions: extensions({
				readOnly: props.readOnly,
				placeholderText: props.label,
				links: props.links,
				keys: props.keys,
				onEscape: () => props.onEscape(),
				onUpdate: (update) => {
					if (update.docChanged) {
						emit('change', update.state.doc.toString())
					}
				},
				handlers: {
					paste: (event, v) => files(event.clipboardData, v.state.selection.main.from) && (event.preventDefault(), true),
					drop: (event, v) => {
						const pos = v.posAtCoords({ x: event.clientX, y: event.clientY }) ?? v.state.selection.main.head
						return files(event.dataTransfer, pos) && (event.preventDefault(), true)
					},
				},
			}),
		}),
	})
})

onBeforeUnmount(() => view?.destroy())

/** The text and the main selection, for the formatting bar. */
function selection() {
	const { from, to } = view.state.selection.main
	return { text: view.state.doc.toString(), range: { from, to } }
}

/**
 * Applies an edit of markdown/format.js and gives the editor the focus back.
 *
 * @param {import('../../markdown/format.js').Edit} edit
 */
function apply(edit) {
	view.dispatch({ changes: edit.changes, selection: EditorSelection.single(edit.selection.anchor, edit.selection.head), scrollIntoView: true, userEvent: 'input.format' })
	view.focus()
}

/**
 * Replaces the whole text (the conflict's Reload): one undo step, so Ctrl+Z brings the
 * user's text back.
 *
 * @param {string} text
 */
function replaceAll(text) {
	view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, userEvent: 'input.reload' })
}

/**
 * Inserts text at a position (an upload's link), on a line of its own if the position is
 * inside a line.
 *
 * @param {number} pos
 * @param {string} text
 */
function insert(pos, text) {
	const at = Math.min(pos, view.state.doc.length)
	view.dispatch({ changes: { from: at, insert: text }, selection: EditorSelection.cursor(at + text.length), userEvent: 'input.drop' })
}

/**
 * Replaces the first occurrence of a text (an upload's placeholder), if it is still there.
 *
 * @param {string} search
 * @param {string} replacement
 * @return {boolean} whether it was found
 */
function replaceText(search, replacement) {
	const at = view.state.doc.toString().indexOf(search)
	if (at < 0) {
		return false
	}
	view.dispatch({ changes: { from: at, to: at + search.length, insert: replacement }, userEvent: 'input.drop' })
	return true
}

/**
 * Moves the cursor to the start of a line and scrolls it to the top (the contents).
 *
 * @param {number} line 1-based
 */
function goToLine(line) {
	const target = view.state.doc.line(Math.min(Math.max(line, 1), view.state.doc.lines))
	view.dispatch({ selection: EditorSelection.cursor(target.from), effects: EditorView.scrollIntoView(target.from, { y: 'start', yMargin: 16 }) })
	view.focus()
}

function focus() {
	view?.focus()
}

defineExpose({ selection, apply, replaceAll, insert, replaceText, goToLine, focus })
</script>

<template>
	<div ref="host" class="code-editor" />
</template>

<style scoped>
.code-editor {
	height: 100%;
	min-height: 0;
}

.code-editor :deep(.cm-editor) {
	height: 100%;
}

/* Nextcloud styles every contenteditable as an input field: not CodeMirror's. */
.code-editor :deep(.cm-content),
.code-editor :deep(.cm-content:focus),
.code-editor :deep(.cm-content:focus-visible) {
	min-height: 100%;
	margin: 0;
	border: none;
	border-radius: 0;
	outline: none;
	box-shadow: none;
	background: transparent;
}
</style>
