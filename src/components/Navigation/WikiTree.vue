<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import TreeItem from './TreeItem.vue'
import { dropInto, droppedFiles, uploadInto } from '../../files/actions.js'
import { moveProblem } from '../../files/names.js'
import { t } from '../../l10n.js'
import { routeTo } from '../../router.js'
import { store, toggleFolder } from '../../store.js'

defineProps({
	selected: { type: String, default: '' },
})

const router = useRouter()
const root = computed(() => store.folders[''])

/**
 * A folder opens or closes in the tree and becomes the current folder (where new pages go),
 * leaving the page shown as it is (as in Markdown Wiki); a file opens.
 */
// Dropped beside the rows: into the wiki root.
const dropTarget = ref(false)
/** @param {DragEvent} event */
function acceptable(event) {
	const types = [...(event.dataTransfer?.types ?? [])]
	if (types.includes('application/x-moondot-path')) {
		return store.dragging !== null && moveProblem(store.dragging.path, '') === ''
	}
	return types.includes('Files')
}
/** @param {DragEvent} event */
function dragOver(event) {
	if (acceptable(event)) {
		event.preventDefault()
		dropTarget.value = true
	}
}
/** @param {DragEvent} event */
async function drop(event) {
	dropTarget.value = false
	if (!acceptable(event)) {
		return
	}
	event.preventDefault()
	if ([...event.dataTransfer.types].includes('application/x-moondot-path')) {
		const dragged = store.dragging
		store.dragging = null
		await dropInto(dragged, '')
	} else {
		await uploadInto('', await droppedFiles(event.dataTransfer))
	}
}

function open(entry) {
	if (entry.type === 'folder') {
		store.currentFolder = entry.path
		return
	}
	router.push(routeTo(entry.path))
}
</script>

<template>
	<div
		class="wiki-tree"
		:class="{ 'wiki-tree--drop': dropTarget }"
		@dragover="dragOver"
		@dragleave="dropTarget = false"
		@drop="drop">
		<NcLoadingIcon v-if="!root || (root.loading && root.entries.length === 0)" :name="t('Loading …')" />
		<p v-else-if="root.error" class="wiki-tree__note">
			{{ root.error }}
		</p>
		<p v-else-if="root.entries.length === 0" class="wiki-tree__note">
			{{ store.view === 'all' ? t('No files found.') : t('No Markdown files found.') }}
		</p>
		<ul
			v-else
			class="wiki-tree__list"
			role="tree"
			:aria-label="t('Pages and folders')">
			<TreeItem
				v-for="entry in root.entries"
				:key="entry.path"
				:entry="entry"
				:selected="selected"
				@open="open"
				@toggle="toggleFolder($event.path)" />
		</ul>
	</div>
</template>

<style scoped>
.wiki-tree {
	min-width: 0;
	min-height: 120px;
	padding: 0 4px 12px;
	overflow-x: hidden;
}

.wiki-tree--drop {
	outline: 2px dashed var(--color-primary-element);
	outline-offset: -2px;
}

.wiki-tree__list {
	margin: 0;
	padding: 0;
}

.wiki-tree__note {
	padding: 8px 12px;
	color: var(--color-text-maxcontrast);
}
</style>
