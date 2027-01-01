<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import { mdiBookOpenPageVariantOutline } from '@mdi/js'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcEmptyContent from '@nextcloud/vue/components/NcEmptyContent'
import NcIconSvgWrapper from '@nextcloud/vue/components/NcIconSvgWrapper'
import { chooseRoot } from '../chooseRoot.js'
import { t } from '../l10n.js'
</script>

<template>
	<NcEmptyContent
		class="first-run"
		:name="t('Choose a folder for Moondot')"
		:description="t('Moondot shows the Markdown files of one folder of your Nextcloud Files as pages. You can change the folder later.')">
		<template #icon>
			<NcIconSvgWrapper :path="mdiBookOpenPageVariantOutline" />
		</template>
		<template #action>
			<NcButton variant="primary" @click="chooseRoot">
				{{ t('Choose folder') }}
			</NcButton>
		</template>
	</NcEmptyContent>
</template>
