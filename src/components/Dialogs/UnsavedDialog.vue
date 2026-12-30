<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import NcDialog from '@nextcloud/vue/components/NcDialog'
import { t } from '../../l10n.js'
import { answer, unsaved } from '../../unsaved.js'

/** Markdown Wiki's "Unsaved changes" dialog (docs/parity.md, E-7), while the guard asks. */
const buttons = [
	{ label: t('Keep editing'), variant: 'secondary', callback: () => answer(false) },
	{ label: t('Discard changes'), variant: 'error', callback: () => answer(true) },
]

/** @param {boolean} open */
function closed(open) {
	if (!open && unsaved.asking) {
		answer(false)
	}
}
</script>

<template>
	<NcDialog
		v-if="unsaved.asking"
		:name="t('Unsaved changes')"
		:buttons="buttons"
		size="small"
		class="unsaved-dialog"
		@update:open="closed">
		<p>{{ t('You have unsaved changes. Do you want to discard them?') }}</p>
		<p class="unsaved-dialog__warning">
			{{ t('Your unsaved changes will be lost.') }}
		</p>
	</NcDialog>
</template>

<style scoped>
.unsaved-dialog__warning {
	margin-top: 8px;
	color: var(--color-text-maxcontrast);
}
</style>
