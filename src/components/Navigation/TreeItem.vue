<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import { mdiChevronDown, mdiChevronRight } from '@mdi/js'
import { computed } from 'vue'
import NcIconSvgWrapper from '@nextcloud/vue/components/NcIconSvgWrapper'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import { kindIcons } from '../../icons.js'
import { t } from '../../l10n.js'
import { store } from '../../store.js'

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
</script>

<template>
	<li class="tree-item" :data-path="entry.path" role="none">
		<button
			type="button"
			class="tree-item__row"
			:class="{ 'tree-item__row--active': active, 'tree-item__row--folder': isFolder }"
			:style="{ '--level': Math.min(level, 8) }"
			:title="entry.name"
			role="treeitem"
			:aria-expanded="isFolder ? open : undefined"
			:aria-current="active ? 'page' : undefined"
			@click="click">
			<span class="tree-item__chevron" aria-hidden="true">
				<NcIconSvgWrapper v-if="isFolder" :path="open ? mdiChevronDown : mdiChevronRight" :size="16" />
			</span>
			<NcIconSvgWrapper class="tree-item__icon" :path="kindIcons[entry.kind] ?? kindIcons.file" :size="18" />
			<span class="tree-item__name">{{ entry.name }}</span>
			<NcLoadingIcon v-if="open && children?.loading" :size="16" />
		</button>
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
	gap: 4px;
	align-items: center;
	width: 100%;
	min-width: 0;
	height: var(--default-clickable-area, 34px);
	min-height: auto;
	margin: 0;
	padding: 0 8px 0 calc(4px + var(--level) * 16px);
	border: none;
	border-radius: var(--border-radius-element, 8px);
	background: transparent;
	color: var(--color-main-text);
	font-weight: normal;
	line-height: normal;
	text-align: start;
	cursor: pointer;
}

.tree-item__row:hover,
.tree-item__row:focus-visible {
	background: var(--color-background-hover);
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
