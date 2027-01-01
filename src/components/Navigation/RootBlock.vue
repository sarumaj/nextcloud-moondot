<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import { mdiFolderOutline, mdiFolderSwapOutline } from '@mdi/js'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcIconSvgWrapper from '@nextcloud/vue/components/NcIconSvgWrapper'
import { chooseRoot } from '../../chooseRoot.js'
import { t } from '../../l10n.js'
import { store } from '../../store.js'
</script>

<template>
	<!-- The Moondot folder as the navigation's header: its name and path, and a button that
	     changes it; before one is chosen, only the button. -->
	<section class="root-block" :aria-label="t('Moondot folder')">
		<p v-if="store.settings.root" class="root-block__name" :title="store.settings.root">
			<NcIconSvgWrapper :path="mdiFolderOutline" :size="20" />
			<span class="root-block__text">
				<span class="root-block__folder">{{ store.settings.rootName }}</span>
				<span class="root-block__path">{{ store.settings.root }}</span>
			</span>
			<NcButton
				class="root-block__change"
				variant="tertiary"
				size="small"
				:aria-label="t('Change folder')"
				:title="t('Change folder')"
				@click="chooseRoot">
				<template #icon>
					<NcIconSvgWrapper :path="mdiFolderSwapOutline" :size="20" />
				</template>
			</NcButton>
		</p>
		<NcButton v-else size="small" @click="chooseRoot">
			{{ t('Choose folder') }}
		</NcButton>
	</section>
</template>

<style scoped>
.root-block {
	padding: 4px 12px 8px;
}

.root-block__name {
	display: flex;
	gap: 6px;
	align-items: center;
	min-width: 0;
	margin: 0;
}

.root-block__text {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-width: 0;
}

.root-block__change {
	flex: none;
}

.root-block__folder,
.root-block__path {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.root-block__path {
	font-size: var(--font-size-small, 13px);
	color: var(--color-text-maxcontrast);
}
</style>
