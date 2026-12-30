<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import { mdiChevronDown, mdiChevronRight, mdiFolderOutline } from '@mdi/js'
import { reactive } from 'vue'
import NcIconSvgWrapper from '@nextcloud/vue/components/NcIconSvgWrapper'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import { api } from '../../api.js'
import { t } from '../../l10n.js'
import { ancestors, basename, compareEntries } from '../../paths.js'
import { store } from '../../store.js'

/**
 * The wiki's folders as a small tree to choose one ("Create in", "Move to"); folders load
 * when opened. `disabled(path)` gives the reason a folder cannot be chosen ('' when it can).
 */
const props = defineProps({
	modelValue: { type: String, required: true },
	disabled: { type: Function, default: () => '' },
	label: { type: String, required: true },
})
const emit = defineEmits(['update:modelValue'])

/** folder path → {open, loading, folders} */
const nodes = reactive(Object.create(null))

/** @param {string} path */
async function load(path) {
	nodes[path] = { open: true, loading: true, folders: nodes[path]?.folders ?? [] }
	try {
		const { entries } = await api.tree(path, false)
		nodes[path].folders = entries.filter((e) => e.type === 'folder').sort(compareEntries).map((e) => e.path)
	} catch {
		nodes[path].folders = []
	} finally {
		nodes[path].loading = false
	}
}

/** @param {string} path */
function toggle(path) {
	if (nodes[path]?.open) {
		nodes[path].open = false
	} else if (nodes[path]) {
		nodes[path].open = true
	} else {
		load(path)
	}
}

/** @param {string} path */
function choose(path) {
	if (!props.disabled(path)) {
		emit('update:modelValue', path)
	}
}

/** The rows to show: depth first through the open folders. */
function rows() {
	const result = []
	const walk = (path, level) => {
		result.push({ path, level })
		if (nodes[path]?.open) {
			for (const child of nodes[path].folders) {
				walk(child, level + 1)
			}
		}
	}
	walk('', 0)
	return result
}

// The root and the folders down to the one chosen are open from the start.
load('')
for (const folder of [...ancestors(props.modelValue), props.modelValue].filter(Boolean)) {
	load(folder)
}
</script>

<template>
	<div class="folder-chooser">
		<p class="folder-chooser__label">
			{{ label }}
		</p>
		<ul class="folder-chooser__list" role="tree" :aria-label="label">
			<li v-for="row in rows()" :key="row.path" role="none">
				<div
					class="folder-chooser__row"
					:class="{ 'folder-chooser__row--chosen': row.path === modelValue, 'folder-chooser__row--disabled': disabled(row.path) }"
					:style="{ '--level': Math.min(row.level, 8) }"
					role="treeitem"
					:aria-selected="row.path === modelValue"
					:aria-disabled="disabled(row.path) ? 'true' : undefined"
					:aria-expanded="nodes[row.path]?.open ?? false"
					:title="disabled(row.path) || undefined">
					<button
						type="button"
						class="folder-chooser__chevron"
						:aria-label="nodes[row.path]?.open ? t('Close folder') : t('Open folder')"
						@click="toggle(row.path)">
						<NcLoadingIcon v-if="nodes[row.path]?.loading" :size="16" />
						<NcIconSvgWrapper v-else :path="nodes[row.path]?.open ? mdiChevronDown : mdiChevronRight" :size="16" />
					</button>
					<button
						type="button"
						class="folder-chooser__name"
						@click="choose(row.path)"
						@dblclick="toggle(row.path)">
						<NcIconSvgWrapper :path="mdiFolderOutline" :size="18" />
						<span class="folder-chooser__text">{{ row.path === '' ? store.settings.rootName : basename(row.path) }}</span>
					</button>
				</div>
			</li>
		</ul>
	</div>
</template>

<style scoped>
.folder-chooser__label {
	margin: 12px 0 4px;
	font-weight: bold;
}

.folder-chooser__list {
	max-height: 40vh;
	margin: 0;
	padding: 4px;
	overflow: auto;
	border: 1px solid var(--color-border);
	border-radius: var(--border-radius-element, 8px);
}

.folder-chooser__row {
	display: flex;
	align-items: center;
	min-width: 0;
	padding-inline-start: calc(var(--level) * 16px);
	border-radius: var(--border-radius-element, 8px);
}

.folder-chooser__row--chosen {
	background: var(--color-primary-element-light);
}

.folder-chooser__row--disabled .folder-chooser__name {
	opacity: 0.5;
	cursor: not-allowed;
}

.folder-chooser__chevron,
.folder-chooser__name {
	display: flex;
	gap: 6px;
	align-items: center;
	min-height: 32px;
	margin: 0;
	padding: 0 4px;
	border: none;
	background: transparent;
	color: var(--color-main-text);
	cursor: pointer;
}

/* Nextcloud's server styles make the icon wrapper a block with the SVG on its text line. */
.folder-chooser__row :deep(.icon-vue) {
	display: flex;
	align-items: center;
	justify-content: center;
}

.folder-chooser__name {
	flex: 1 1 auto;
	min-width: 0;
	text-align: start;
}

.folder-chooser__text {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
</style>
