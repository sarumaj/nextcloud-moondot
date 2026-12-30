<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import NcButton from '@nextcloud/vue/components/NcButton'
import CreateMenu from './CreateMenu.vue'
import { t } from '../../l10n.js'
import { setView, store } from '../../store.js'
</script>

<template>
	<div class="view-switch" role="group" :aria-label="t('Files shown')">
		<NcButton
			size="small"
			:variant="store.view === 'markdown' ? 'secondary' : 'tertiary'"
			:aria-pressed="store.view === 'markdown'"
			@click="setView('markdown')">
			{{ t('Markdown') }}
		</NcButton>
		<NcButton
			size="small"
			:variant="store.view === 'all' ? 'secondary' : 'tertiary'"
			:aria-pressed="store.view === 'all'"
			@click="setView('all')">
			{{ t('All files') }}
		</NcButton>
		<CreateMenu class="view-switch__create" />
	</div>
</template>

<style scoped>
.view-switch {
	display: flex;
	gap: 4px;
	align-items: center;
	padding: 0 12px 6px;
}

.view-switch__create {
	margin-inline-start: auto;
}
</style>
