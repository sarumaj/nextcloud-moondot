<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import { computed, onMounted } from 'vue'
import { t } from '../../l10n.js'
import { basename, pageTitle } from '../../paths.js'
import { routeTo } from '../../router.js'
import { loadPages, store } from '../../store.js'

/** "← Previous" and "Next →": the neighbouring pages in tree order, of the whole wiki. */
const props = defineProps({
	path: { type: String, required: true },
})

onMounted(() => loadPages().catch(() => {}))

const neighbours = computed(() => {
	const pages = store.pages ?? []
	const index = pages.indexOf(props.path)
	return {
		previous: index > 0 ? pages[index - 1] : null,
		next: index >= 0 && index < pages.length - 1 ? pages[index + 1] : null,
	}
})
</script>

<template>
	<nav v-if="neighbours.previous || neighbours.next" class="prev-next" :aria-label="t('Page navigation')">
		<RouterLink
			v-if="neighbours.previous"
			class="prev-next__link"
			:to="routeTo(neighbours.previous)"
			:title="t('Previous: {page}', { page: pageTitle(basename(neighbours.previous)) })">
			<span class="prev-next__label">{{ t('← Previous') }}</span>
			<span class="prev-next__name">{{ pageTitle(basename(neighbours.previous)) }}</span>
		</RouterLink>
		<span v-else />
		<RouterLink
			v-if="neighbours.next"
			class="prev-next__link prev-next__link--next"
			:to="routeTo(neighbours.next)"
			:title="t('Next: {page}', { page: pageTitle(basename(neighbours.next)) })">
			<span class="prev-next__label">{{ t('Next →') }}</span>
			<span class="prev-next__name">{{ pageTitle(basename(neighbours.next)) }}</span>
		</RouterLink>
	</nav>
</template>

<style scoped>
.prev-next {
	display: grid;
	grid-template-columns: 1fr 1fr;
	gap: 16px;
	margin-top: 32px;
	padding-top: 16px;
	border-top: 1px solid var(--color-border);
}

.prev-next__link {
	display: flex;
	flex-direction: column;
	min-width: 0;
	padding: 10px 12px;
	border: 1px solid var(--color-border);
	border-radius: var(--border-radius-large, 10px);
	color: var(--color-main-text);
}

.prev-next__link:hover {
	background: var(--color-background-hover);
}

.prev-next__link--next {
	text-align: end;
}

.prev-next__label {
	font-size: var(--font-size-small, 13px);
	color: var(--color-text-maxcontrast);
}

.prev-next__name {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

@media (max-width: 700px) {
	.prev-next {
		grid-template-columns: 1fr;
	}
}
</style>
