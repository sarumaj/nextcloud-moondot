<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import { mdiChevronDown, mdiChevronRight } from '@mdi/js'
import { computed, onBeforeUnmount, ref } from 'vue'
import NcIconSvgWrapper from '@nextcloud/vue/components/NcIconSvgWrapper'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import EntryActions from './EntryActions.vue'
import { dropInto, droppedFiles, uploadInto } from '../../files/actions.js'
import { moveProblem } from '../../files/names.js'
import { kindIcons } from '../../icons.js'
import { t } from '../../l10n.js'
import { store, toggleFolder } from '../../store.js'

/**
 * One row of the tree and, for an open folder, its children. The row is as wide as the
 * pane: a long name is cut with an ellipsis and shown whole as the tooltip, and nothing
 * scrolls the tree sideways (Markdown Wiki's rows grew to the longest name: parity B-1).
 */
const props = defineProps({
	entry: { type: Object, required: true },
	level: { type: Number, default: 0 },
	/** The wiki path of the page or file shown. */
	selected: { type: String, default: '' },
})
const emit = defineEmits(['open', 'toggle'])

const isFolder = computed(() => props.entry.type === 'folder')
const open = computed(() => isFolder.value && store.expanded.has(props.entry.path))
const children = computed(() => store.folders[props.entry.path])
const active = computed(() => props.selected === props.entry.path)

function click() {
	if (isFolder.value) {
		emit('toggle', props.entry)
	}
	emit('open', props.entry)
}

/** The row's menu: its `⋯` button, or a right click on the row. */
const menuOpen = ref(false)
function contextMenu(event) {
	event.preventDefault()
	menuOpen.value = true
}

// Drag and drop (parity M-9): a row is dragged to a folder to move it there; files dropped
// from the computer are uploaded into it. A closed folder opens after 700 ms of hovering.
const DRAG_TYPE = 'application/x-moondot-path'
const dropTarget = ref(false)
let openTimer = null

/** @param {DragEvent} event */
function dragStart(event) {
	event.dataTransfer.setData(DRAG_TYPE, props.entry.path)
	event.dataTransfer.setData('text/plain', props.entry.path)
	event.dataTransfer.effectAllowed = 'move'
	store.dragging = props.entry
}

function dragEnd() {
	store.dragging = null
}

/** @param {DragEvent} event whether it is a drag of a row or of files (else not ours) */
function recognised(event) {
	const types = [...(event.dataTransfer?.types ?? [])]
	return types.includes(DRAG_TYPE) || types.includes('Files')
}

/** @param {DragEvent} event */
function acceptable(event) {
	if (!isFolder.value || !props.entry.permissions?.create) {
		return false
	}
	const types = [...(event.dataTransfer?.types ?? [])]
	if (types.includes(DRAG_TYPE)) {
		return store.dragging !== null && moveProblem(store.dragging.path, props.entry.path) === ''
	}
	return types.includes('Files')
}

/** @param {DragEvent} event */
function dragOver(event) {
	if (!recognised(event)) {
		return
	}
	// Not on to the tree, which would take it into the root.
	event.stopPropagation()
	if (!acceptable(event)) {
		event.dataTransfer.dropEffect = 'none'
		return
	}
	event.preventDefault()
	event.dataTransfer.dropEffect = [...event.dataTransfer.types].includes('Files') ? 'copy' : 'move'
	if (!dropTarget.value) {
		dropTarget.value = true
		if (!open.value) {
			openTimer = setTimeout(() => toggleFolder(props.entry.path), 700)
		}
	}
}

function dragLeave() {
	dropTarget.value = false
	clearTimeout(openTimer)
}

/** @param {DragEvent} event */
async function drop(event) {
	if (!recognised(event)) {
		return
	}
	event.preventDefault()
	event.stopPropagation()
	dragLeave()
	if (!acceptable(event)) {
		return
	}
	if ([...event.dataTransfer.types].includes(DRAG_TYPE)) {
		const dragged = store.dragging
		store.dragging = null
		await dropInto(dragged, props.entry.path)
	} else {
		await uploadInto(props.entry.path, await droppedFiles(event.dataTransfer))
	}
}

onBeforeUnmount(() => clearTimeout(openTimer))
</script>

<template>
	<li class="tree-item" :data-path="entry.path" role="none">
		<div
			class="tree-item__row"
			:class="{ 'tree-item__row--active': active, 'tree-item__row--folder': isFolder, 'tree-item__row--drop': dropTarget }"
			:style="{ '--level': Math.min(level, 8) }"
			:title="entry.name"
			role="treeitem"
			:aria-expanded="isFolder ? open : undefined"
			:aria-current="active ? 'page' : undefined"
			:draggable="entry.permissions?.delete ? 'true' : 'false'"
			@contextmenu="contextMenu"
			@dragstart="dragStart"
			@dragend="dragEnd"
			@dragover="dragOver"
			@dragleave="dragLeave"
			@drop="drop">
			<button type="button" class="tree-item__main" @click="click">
				<span class="tree-item__chevron" aria-hidden="true">
					<NcIconSvgWrapper v-if="isFolder" :path="open ? mdiChevronDown : mdiChevronRight" :size="16" />
				</span>
				<NcIconSvgWrapper class="tree-item__icon" :path="kindIcons[entry.kind] ?? kindIcons.file" :size="18" />
				<span class="tree-item__name">{{ entry.name }}</span>
				<NcLoadingIcon v-if="open && children?.loading" :size="16" />
			</button>
			<EntryActions v-model:open="menuOpen" :entry="entry" class="tree-item__actions" />
		</div>
		<ul v-if="open && children" class="tree-item__children" role="group">
			<li
				v-if="children.error"
				class="tree-item__note"
				role="none"
				:style="{ '--level': Math.min(level + 1, 8) }">
				{{ children.error }}
			</li>
			<li
				v-else-if="!children.loading && children.entries.length === 0"
				class="tree-item__note"
				role="none"
				:style="{ '--level': Math.min(level + 1, 8) }">
				{{ t('Empty') }}
			</li>
			<TreeItem
				v-for="child in children.entries"
				:key="child.path"
				:entry="child"
				:level="level + 1"
				:selected="selected"
				@open="emit('open', $event)"
				@toggle="emit('toggle', $event)" />
		</ul>
	</li>
</template>

<style scoped>
.tree-item {
	min-width: 0;
	list-style: none;
}

.tree-item__row {
	display: flex;
	align-items: center;
	width: 100%;
	min-width: 0;
	height: var(--default-clickable-area, 34px);
	border-radius: var(--border-radius-element, 8px);
	color: var(--color-main-text);
}

.tree-item__main {
	display: flex;
	flex: 1 1 auto;
	gap: 4px;
	align-items: center;
	min-width: 0;
	height: 100%;
	min-height: auto;
	margin: 0;
	padding: 0 4px 0 calc(4px + var(--level) * 16px);
	border: none;
	border-radius: var(--border-radius-element, 8px);
	background: transparent;
	color: inherit;
	font-weight: inherit;
	line-height: normal;
	text-align: start;
	cursor: pointer;
}

.tree-item__row:hover,
.tree-item__row:focus-within {
	background: var(--color-background-hover);
}

.tree-item__row--drop {
	outline: 2px solid var(--color-primary-element);
	outline-offset: -2px;
}

/* The menu button shows on hover and focus (and while open), always on touch screens. */
.tree-item__actions {
	flex: 0 0 auto;
	opacity: 0;
}

.tree-item__row:hover .tree-item__actions,
.tree-item__row:focus-within .tree-item__actions,
.tree-item__actions:has([aria-expanded='true']) {
	opacity: 1;
}

@media (hover: none) {
	.tree-item__actions {
		opacity: 1;
	}
}

.tree-item__row--active {
	background: var(--color-primary-element-light);
	color: var(--color-primary-element-light-text);
	font-weight: 600;
}

.tree-item__chevron {
	display: flex;
	flex: 0 0 16px;
	justify-content: center;
}

/* Nextcloud's server styles make the wrapper a block with the SVG inline on its text line, above
   the middle of the row; as a flex box it centres the SVG. */
.tree-item__row .tree-item__icon {
	display: flex;
	flex: 0 0 auto;
	align-items: center;
	justify-content: center;
}

/* The long-name fix: the name takes the room left and is cut, never widening the row. */
.tree-item__name {
	flex: 1 1 auto;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.tree-item__children {
	margin: 0;
	padding: 0;
}

.tree-item__note {
	padding: 4px 8px 4px calc(28px + var(--level) * 16px);
	color: var(--color-text-maxcontrast);
	font-size: var(--font-size-small, 13px);
	list-style: none;
}
</style>
