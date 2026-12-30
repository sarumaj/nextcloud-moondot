<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import NcAppNavigationSearch from '@nextcloud/vue/components/NcAppNavigationSearch'
import { t } from '../../l10n.js'
import { clearSearch, search, setQuery } from '../../search.js'

/**
 * The search box at the top of the navigation: Escape clears it, Arrow down goes to the
 * results; `focused` tells the navigation to show the recent searches while it is empty.
 */
const emit = defineEmits(['focus'])

/**
 * Whether the focus stays in the search (the box or its results, as when Arrow down moves it).
 *
 * @param {EventTarget|null} element
 */
function inSearch(element) {
	return !!element?.closest?.('.search-box, .search-results')
}

/** @param {KeyboardEvent} event */
function keydown(event) {
	if (event.key === 'Escape' && search.query !== '') {
		event.stopPropagation()
		clearSearch()
	} else if (event.key === 'ArrowDown') {
		const first = document.querySelector('.search-results__link, .recent-searches__query')
		if (first) {
			event.preventDefault()
			first.focus()
		}
	} else if (event.key === 'Enter') {
		setQuery(search.query, true)
	}
}
</script>

<template>
	<div
		class="search-box"
		@keydown="keydown"
		@focusin="emit('focus', true)"
		@focusout="(event) => emit('focus', inSearch(event.relatedTarget))">
		<NcAppNavigationSearch
			:modelValue="search.query"
			:label="t('Search…')"
			@update:modelValue="setQuery" />
	</div>
</template>
