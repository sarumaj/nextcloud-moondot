<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import { computed, ref, watch } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcEmptyContent from '@nextcloud/vue/components/NcEmptyContent'
import NcIconSvgWrapper from '@nextcloud/vue/components/NcIconSvgWrapper'
import WikiBreadcrumbs from './Page/WikiBreadcrumbs.vue'
import { api, davUrl } from '../api.js'
import { kindIcons } from '../icons.js'
import { t } from '../l10n.js'
import { basename, parent, relative } from '../paths.js'
import { loadFolder, store } from '../store.js'

/** A file that is not a page: its kind, its path in the wiki, "Copy relative path", a download. */
const props = defineProps({
	path: { type: String, required: true },
	/** The page shown before (relative paths are copied relative to it), '' for the root. */
	fromPage: { type: String, default: '' },
})

const copied = ref(false)
const copyError = ref(false)
// The Markdown view's folders list pages and folders only: there the file is looked up in a
// listing of every file of its folder.
const listing = ref(null)
const listingError = ref('')
let generation = 0
const entries = computed(() => (store.view === 'all' ? store.folders[parent(props.path)]?.entries : listing.value))
const entry = computed(() => entries.value?.find((e) => e.path === props.path))
const missing = computed(() => !listingError.value && !!entries.value && !entry.value
	&& (store.view !== 'all' || !store.folders[parent(props.path)].loading))
const kinds = {
	markdown: () => t('Markdown document'),
	image: () => t('Image'),
	pdf: () => t('PDF document'),
	text: () => t('Text file'),
	code: () => t('Code file'),
	archive: () => t('Archive'),
	file: () => t('File'),
}
const relativePath = computed(() => relative(props.fromPage, props.path))

watch([() => props.path, () => store.view], async ([path]) => {
	store.currentFolder = parent(path)
	loadFolder(parent(path))
	listing.value = null
	listingError.value = ''
	const current = ++generation
	if (store.view !== 'all') {
		try {
			const { entries } = await api.tree(parent(path), true)
			if (current === generation) {
				listing.value = entries
			}
		} catch (e) {
			if (current === generation) {
				listingError.value = e.message
			}
		}
	}
}, { immediate: true })

async function copy() {
	try {
		await navigator.clipboard.writeText(relativePath.value)
		copied.value = true
		copyError.value = false
		setTimeout(() => {
			copied.value = false
		}, 1800)
	} catch {
		copyError.value = true
	}
}
</script>

<template>
	<div class="resource-view">
		<header class="resource-view__toolbar">
			<WikiBreadcrumbs :path="path" />
		</header>
		<NcEmptyContent v-if="listingError" :name="listingError" />
		<NcEmptyContent v-else-if="missing" :name="t('This file was not found.')" />
		<div v-else class="resource-view__body">
			<NcIconSvgWrapper :path="kindIcons[entry?.kind] ?? kindIcons.file" :size="64" />
			<h1 class="resource-view__name">
				{{ basename(path) }}
			</h1>
			<p class="resource-view__kind">
				{{ (kinds[entry?.kind] ?? kinds.file)() }}
			</p>
			<p class="resource-view__label">
				{{ t('Relative path') }}
			</p>
			<code class="resource-view__path">{{ relativePath }}</code>
			<div class="resource-view__buttons">
				<NcButton @click="copy">
					{{ copied ? t('Copied') : t('Copy relative path') }}
				</NcButton>
				<NcButton :href="davUrl(store.settings.root, path)" :download="basename(path)">
					{{ t('Download') }}
				</NcButton>
			</div>
			<p v-if="copyError" class="resource-view__error">
				{{ t('Failed to copy path.') }}
			</p>
		</div>
	</div>
</template>

<style scoped>
.resource-view__toolbar {
	display: flex;
	align-items: center;
	min-height: var(--header-height, 50px);
	padding: 4px 8px 4px calc(var(--default-clickable-area, 34px) + 12px);
	border-bottom: 1px solid var(--color-border);
}

.resource-view__body {
	display: flex;
	flex-direction: column;
	gap: 8px;
	align-items: center;
	max-width: 700px;
	margin: 48px auto;
	padding: 0 16px;
	text-align: center;
}

.resource-view__name {
	margin: 0;
	font-size: 1.5em;
	overflow-wrap: anywhere;
}

.resource-view__kind,
.resource-view__label {
	margin: 0;
	color: var(--color-text-maxcontrast);
}

.resource-view__path {
	max-width: 100%;
	padding: 4px 8px;
	border-radius: var(--border-radius, 4px);
	background: var(--color-background-dark);
	overflow-wrap: anywhere;
}

.resource-view__buttons {
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
	justify-content: center;
	margin-top: 8px;
}

.resource-view__error {
	color: var(--color-error-text);
}
</style>
