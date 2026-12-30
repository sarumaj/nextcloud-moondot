<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import TreeItem from './TreeItem.vue'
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
function open(entry) {
	if (entry.type === 'folder') {
		store.currentFolder = entry.path
		return
	}
	router.push(routeTo(entry.path))
}
</script>

<template>
	<div class="wiki-tree">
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
	padding: 0 4px 12px;
	overflow-x: hidden;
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
