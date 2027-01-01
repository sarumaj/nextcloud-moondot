<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import { mdiChevronRight } from '@mdi/js'
import { computed, watch } from 'vue'
import NcEmptyContent from '@nextcloud/vue/components/NcEmptyContent'
import NcIconSvgWrapper from '@nextcloud/vue/components/NcIconSvgWrapper'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import WikiBreadcrumbs from './Page/WikiBreadcrumbs.vue'
import { kindIcons } from '../icons.js'
import { n, t } from '../l10n.js'
import { routeTo } from '../router.js'
import { loadFolder, store } from '../store.js'

/** A folder's entries in the main area: the root's when nothing else is shown. */
const props = defineProps({
	path: { type: String, required: true },
})

const folder = computed(() => store.folders[props.path])
const name = computed(() => props.path === '' ? (store.settings.rootName || t('Moondot folder')) : props.path.split('/').pop())
const typeLabel = (entry) => entry.type === 'folder' ? t('Folder') : entry.kind === 'markdown' ? t('Markdown') : t('File')

watch(() => props.path, (path) => {
	store.currentFolder = path
	loadFolder(path)
}, { immediate: true })
</script>

<template>
	<div class="folder-view">
		<header class="folder-view__toolbar">
			<WikiBreadcrumbs :path="path" folder />
			<slot name="actions" />
		</header>
		<div class="folder-view__scroll">
			<h1 class="folder-view__title">
				{{ name }}
			</h1>
			<NcLoadingIcon v-if="!folder || (folder.loading && folder.entries.length === 0)" :size="32" />
			<NcEmptyContent v-else-if="folder.error" :name="folder.error" />
			<template v-else>
				<p class="folder-view__count">
					{{ n('{count} item', '{count} items', folder.entries.length, { count: folder.entries.length }) }}
				</p>
				<p v-if="folder.entries.length === 0" class="folder-view__empty">
					{{ store.view === 'all' ? t('This folder is empty.') : t('No Markdown files or folders in this folder.') }}
				</p>
				<ul v-else class="folder-view__list">
					<li v-for="entry in folder.entries" :key="entry.path">
						<RouterLink
							class="folder-view__row"
							:to="routeTo(entry.path, entry.type === 'folder' ? 'folder' : 'item')"
							:title="entry.name"
							:data-path="entry.path">
							<NcIconSvgWrapper :path="kindIcons[entry.kind] ?? kindIcons.file" :size="20" />
							<span class="folder-view__name">{{ entry.name }}</span>
							<span class="folder-view__type">{{ typeLabel(entry) }}</span>
							<NcIconSvgWrapper :path="mdiChevronRight" :size="20" />
						</RouterLink>
					</li>
				</ul>
			</template>
		</div>
	</div>
</template>

<style scoped>
.folder-view__toolbar {
	display: flex;
	gap: 8px;
	align-items: center;
	min-height: var(--header-height, 50px);
	padding: 4px 8px 4px calc(var(--default-clickable-area, 34px) + 12px);
	border-bottom: 1px solid var(--color-border);
}

.folder-view__scroll {
	max-width: 1000px;
	margin: 0 auto;
	padding: 24px 48px;
}

.folder-view__title {
	margin: 0;
	font-size: 2em;
	font-weight: normal;
	overflow-wrap: anywhere;
}

.folder-view__count,
.folder-view__empty {
	color: var(--color-text-maxcontrast);
}

.folder-view__list {
	margin: 16px 0 0;
	padding: 0;
	border-top: 1px solid var(--color-border);
	list-style: none;
}

.folder-view__row {
	display: flex;
	gap: 12px;
	align-items: center;
	min-width: 0;
	padding: 12px 16px;
	border-bottom: 1px solid var(--color-border);
	color: var(--color-main-text);
}

.folder-view__row:hover,
.folder-view__row:focus-visible {
	background: var(--color-background-hover);
}

.folder-view__name {
	flex: 1 1 auto;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.folder-view__type {
	flex: 0 0 auto;
	color: var(--color-text-maxcontrast);
	font-size: var(--font-size-small, 13px);
}

@media (max-width: 800px) {
	.folder-view__scroll {
		padding: 16px;
	}
}
</style>
