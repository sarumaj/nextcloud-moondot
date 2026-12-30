<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import { mdiFilePlusOutline, mdiFileUploadOutline, mdiFolderPlusOutline, mdiFolderUploadOutline, mdiPlus } from '@mdi/js'
import NcActionButton from '@nextcloud/vue/components/NcActionButton'
import NcActions from '@nextcloud/vue/components/NcActions'
import NcIconSvgWrapper from '@nextcloud/vue/components/NcIconSvgWrapper'
import { chooseUpload, newFolder, newPage } from '../../files/actions.js'
import { t } from '../../l10n.js'

/** Markdown Wiki's "+" (parity M-2): new pages, folders and uploads in the current folder. */
</script>

<template>
	<NcActions
		forceMenu
		:aria-label="t('Create')"
		:title="t('Create')"
		variant="secondary"
		class="create-menu">
		<template #icon>
			<NcIconSvgWrapper :path="mdiPlus" />
		</template>
		<NcActionButton closeAfterClick @click="newPage()">
			<template #icon>
				<NcIconSvgWrapper :path="mdiFilePlusOutline" :size="20" />
			</template>
			{{ t('New Markdown file') }}
		</NcActionButton>
		<NcActionButton closeAfterClick @click="newFolder()">
			<template #icon>
				<NcIconSvgWrapper :path="mdiFolderPlusOutline" :size="20" />
			</template>
			{{ t('New folder') }}
		</NcActionButton>
		<NcActionButton closeAfterClick @click="chooseUpload(undefined, false)">
			<template #icon>
				<NcIconSvgWrapper :path="mdiFileUploadOutline" :size="20" />
			</template>
			{{ t('Upload file') }}
		</NcActionButton>
		<NcActionButton closeAfterClick @click="chooseUpload(undefined, true)">
			<template #icon>
				<NcIconSvgWrapper :path="mdiFolderUploadOutline" :size="20" />
			</template>
			{{ t('Upload folder') }}
		</NcActionButton>
	</NcActions>
</template>
