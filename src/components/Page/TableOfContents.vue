<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import { t } from '../../l10n.js'

/** "On this page": h1 to h3, the heading being read highlighted. */
defineProps({
	headings: { type: Array, required: true },
	active: { type: String, default: '' },
})
const emit = defineEmits(['go'])
</script>

<template>
	<nav class="toc" :aria-label="t('Table of contents')">
		<h2 class="toc__title">
			{{ t('On this page') }}
		</h2>
		<ul class="toc__list">
			<li v-for="heading in headings" :key="heading.id" :class="`toc__item--${heading.level}`">
				<a
					:href="`#${heading.id}`"
					class="toc__link"
					:class="{ 'toc__link--active': heading.id === active }"
					:aria-current="heading.id === active ? 'location' : undefined"
					:title="heading.text"
					@click.prevent="emit('go', heading.id)">
					{{ heading.text }}
				</a>
			</li>
		</ul>
	</nav>
</template>

<style scoped>
.toc {
	position: sticky;
	top: 0;
	max-height: calc(100vh - 120px);
	overflow-y: auto;
	padding: 8px 0;
}

.toc__title {
	margin: 0 0 8px;
	font-size: var(--font-size-small, 13px);
	font-weight: bold;
	color: var(--color-text-maxcontrast);
	text-transform: uppercase;
}

.toc__list {
	margin: 0;
	padding: 0;
	list-style: none;
}

.toc__link {
	display: block;
	overflow: hidden;
	padding: 3px 8px;
	border-radius: var(--border-radius-element, 8px);
	color: var(--color-main-text);
	text-overflow: ellipsis;
	white-space: nowrap;
}

.toc__item--2 .toc__link {
	padding-inline-start: 20px;
}

.toc__item--3 .toc__link {
	padding-inline-start: 32px;
}

.toc__link:hover {
	background: var(--color-background-hover);
}

.toc__link--active {
	background: var(--color-primary-element-light);
	color: var(--color-primary-element-light-text);
	font-weight: 600;
}
</style>
