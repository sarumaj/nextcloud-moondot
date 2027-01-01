<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import { computed, ref, watch } from 'vue'
import { api } from '../../api.js'
import { backlinksTo } from '../../backlinks.js'
import { t } from '../../l10n.js'
import { basename, pageTitle, parent } from '../../paths.js'
import { routeTo } from '../../router.js'
import { loadPages, wikiIndex } from '../../store.js'

/**
 * "Linked from": the pages with a wikilink or Markdown link to this one. The API finds the
 * pages that name it, src/backlinks.js keeps those whose rendering links to it; asked again
 * for each page shown, so edits and renames elsewhere count the next time.
 */
const props = defineProps({
	path: { type: String, required: true },
})

const answer = ref(null)
let generation = 0

async function load() {
	const mine = ++generation
	answer.value = null
	try {
		const [found] = await Promise.all([api.backlinks(props.path), loadPages()])
		if (mine === generation) {
			answer.value = found
		}
	} catch {
		// Secondary to the page: nothing is shown when they cannot be found.
	}
}

const pages = computed(() => {
	const index = wikiIndex()
	return answer.value && index ? backlinksTo(props.path, answer.value.pages, index) : []
})

watch(() => props.path, load, { immediate: true })
</script>

<template>
	<section v-if="pages.length || answer?.truncated" class="page-backlinks" aria-labelledby="page-backlinks-title">
		<h2 id="page-backlinks-title" class="page-backlinks__title">
			{{ t('Linked from') }}
		</h2>
		<ul class="page-backlinks__list">
			<li v-for="page in pages" :key="page">
				<RouterLink class="page-backlinks__link" :to="routeTo(page)" :title="page">
					<span class="page-backlinks__name">{{ pageTitle(basename(page)) }}</span>
					<span v-if="parent(page)" class="page-backlinks__folder">{{ parent(page) }}</span>
				</RouterLink>
			</li>
		</ul>
		<p v-if="answer.truncated" class="page-backlinks__note">
			{{ t('Not every page of this large Moondot folder was searched for links.') }}
		</p>
	</section>
</template>

<style scoped>
.page-backlinks {
	margin-top: 32px;
	padding-top: 16px;
	border-top: 1px solid var(--color-border);
}

.page-backlinks__title {
	margin: 0 0 8px;
	font-size: 1.1em;
	font-weight: bold;
}

.page-backlinks__list {
	display: flex;
	flex-direction: column;
	gap: 2px;
	margin: 0;
	padding: 0;
	list-style: none;
}

.page-backlinks__link {
	display: flex;
	gap: 8px;
	align-items: baseline;
	min-width: 0;
	padding: 4px 8px;
	border-radius: var(--border-radius, 4px);
	color: var(--color-main-text);
}

.page-backlinks__link:hover,
.page-backlinks__link:focus-visible {
	background: var(--color-background-hover);
}

.page-backlinks__name {
	flex: 0 1 auto;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.page-backlinks__folder,
.page-backlinks__note {
	color: var(--color-text-maxcontrast);
	font-size: var(--font-size-small, 13px);
}

.page-backlinks__folder {
	flex: 0 1000 auto;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
</style>
