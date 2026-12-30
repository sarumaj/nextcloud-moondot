<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import NcDialog from '@nextcloud/vue/components/NcDialog'
import { t } from '../../l10n.js'

/**
 * The page was changed elsewhere since the editor loaded it (the save's etag no longer
 * matched). The user overwrites it, reloads it (Undo brings their text back) or goes on
 * editing.
 */
defineProps({
	message: { type: String, required: true },
})
const emit = defineEmits(['overwrite', 'reload', 'close'])

const buttons = [
	{ label: t('Keep editing'), variant: 'tertiary', callback: () => emit('close') },
	{ label: t('Reload'), variant: 'secondary', callback: () => emit('reload') },
	{ label: t('Overwrite'), variant: 'error', callback: () => emit('overwrite') },
]
</script>

<template>
	<NcDialog
		:name="t('Changed elsewhere')"
		:buttons="buttons"
		size="normal"
		class="conflict-dialog"
		@update:open="(open) => open || emit('close')">
		<p>{{ message }}</p>
		<ul class="conflict-dialog__choices">
			<li><strong>{{ t('Reload') }}</strong>: {{ t('shows the page as it is now. Undo (Ctrl+Z) brings your text back.') }}</li>
			<li><strong>{{ t('Overwrite') }}</strong>: {{ t('saves your text over the other changes. Nextcloud keeps the other version in the file\'s versions.') }}</li>
		</ul>
	</NcDialog>
</template>

<style scoped>
.conflict-dialog__choices {
	margin: 8px 0 0;
	padding-inline-start: 20px;
	list-style: disc;
}
</style>
