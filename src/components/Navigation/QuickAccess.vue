<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import { mdiChevronDown, mdiChevronRight, mdiHistory, mdiStar } from '@mdi/js'
import { computed, onMounted, ref } from 'vue'
import NcIconSvgWrapper from '@nextcloud/vue/components/NcIconSvgWrapper'
import { kindIcons } from '../../icons.js'
import { t } from '../../l10n.js'
import { basename, isPage, pageTitle, parent } from '../../paths.js'
import { routeTo } from '../../router.js'
import { loadQuickAccess, store } from '../../store.js'

/**
 * Favourites and recent pages above the tree, each a section that folds (remembered in
 * localStorage); a section without entries is not shown.
 */
const props = defineProps({
	/** The path shown, marked in the lists. */
	selected: { type: String, default: '' },
})

const folded = ref(new Set(JSON.parse(localStorage.getItem('moondot:quick-folded') ?? '["recent"]')))

function toggle(section) {
	const next = new Set(folded.value)
	if (!next.delete(section)) {
		next.add(section)
	}
	folded.value = next
	localStorage.setItem('moondot:quick-folded', JSON.stringify([...next]))
}

const sections = computed(() => [
	{
		id: 'favorites',
		title: t('Favourites'),
		icon: mdiStar,
		items: (store.favorites ?? []).map((entry) => ({
			path: entry.path,
			name: entry.type === 'folder' || !isPage(entry.name) ? entry.name : pageTitle(entry.name),
			icon: kindIcons[entry.kind] ?? kindIcons.file,
			to: routeTo(entry.path, entry.type === 'folder' ? 'folder' : 'item'),
		})),
	},
	{
		id: 'recent',
		title: t('Recent pages'),
		icon: mdiHistory,
		items: (store.recent ?? []).map((path) => ({
			path,
			name: pageTitle(basename(path)),
			icon: kindIcons.markdown,
			to: routeTo(path),
		})),
	},
].filter((section) => section.items.length > 0))

onMounted(() => {
	if (store.recent === null || store.favorites === null) {
		loadQuickAccess().catch(() => {})
	}
})
</script>

<template>
	<div v-if="sections.length" class="quick-access">
		<section v-for="section in sections" :key="section.id" :class="`quick-access__section quick-access__section--${section.id}`">
			<h2 class="quick-access__heading">
				<button
					type="button"
					class="quick-access__toggle"
					:aria-expanded="!folded.has(section.id)"
					@click="toggle(section.id)">
					<NcIconSvgWrapper :path="folded.has(section.id) ? mdiChevronRight : mdiChevronDown" :size="16" />
					<NcIconSvgWrapper :path="section.icon" :size="18" />
					<span>{{ section.title }}</span>
				</button>
			</h2>
			<ul v-show="!folded.has(section.id)" class="quick-access__list">
				<li v-for="item in section.items" :key="item.path">
					<RouterLink
						class="quick-access__item"
						:class="{ 'quick-access__item--active': item.path === props.selected }"
						:to="item.to"
						:title="item.path"
						:aria-current="item.path === props.selected ? 'page' : undefined">
						<NcIconSvgWrapper :path="item.icon" :size="18" />
						<span class="quick-access__name">{{ item.name }}</span>
						<span v-if="parent(item.path)" class="quick-access__folder">{{ parent(item.path) }}</span>
					</RouterLink>
				</li>
			</ul>
		</section>
	</div>
</template>

<style scoped>
.quick-access {
	padding: 0 4px 4px;
	border-bottom: 1px solid var(--color-border);
	margin-bottom: 4px;
}

.quick-access__heading {
	margin: 0;
	font-size: inherit;
	font-weight: normal;
}

.quick-access__toggle,
.quick-access__item {
	display: flex;
	gap: 4px;
	align-items: center;
	width: 100%;
	min-width: 0;
	height: var(--default-clickable-area, 34px);
	min-height: auto;
	margin: 0;
	padding: 0 4px;
	border: none;
	border-radius: var(--border-radius-element, 8px);
	background: transparent;
	color: var(--color-main-text);
	font-weight: inherit;
	line-height: normal;
	text-align: start;
	cursor: pointer;
}

.quick-access__toggle {
	color: var(--color-text-maxcontrast);
}

.quick-access__item {
	padding-inline-start: 24px;
}

.quick-access__toggle:hover,
.quick-access__toggle:focus-visible,
.quick-access__item:hover,
.quick-access__item:focus-visible {
	background: var(--color-background-hover);
}

.quick-access__item--active {
	background: var(--color-primary-element-light);
	color: var(--color-primary-element-light-text);
	font-weight: 600;
}

/* As the tree: the wrapper as a flex box centres the SVG in the row. */
.quick-access :deep(.icon-vue) {
	display: flex;
	flex: 0 0 auto;
	align-items: center;
	justify-content: center;
}

.quick-access__list {
	margin: 0;
	padding: 0;
	list-style: none;
}

.quick-access__name {
	flex: 0 1 auto;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.quick-access__folder {
	flex: 1 1000 auto;
	min-width: 0;
	overflow: hidden;
	color: var(--color-text-maxcontrast);
	font-size: var(--font-size-small, 13px);
	text-overflow: ellipsis;
	white-space: nowrap;
}

.quick-access__item--active .quick-access__folder {
	color: inherit;
}
</style>
