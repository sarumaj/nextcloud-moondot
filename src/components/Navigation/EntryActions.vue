<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import { mdiContentCopy, mdiContentDuplicate, mdiDownload, mdiFilePlusOutline, mdiFileUploadOutline, mdiFolderMoveOutline, mdiFolderPlusOutline, mdiFolderUploadOutline, mdiInformationOutline, mdiLinkVariant, mdiOpenInApp, mdiPencilOutline, mdiRenameOutline, mdiStar, mdiStarOutline, mdiTrashCanOutline } from '@mdi/js'
import { showError } from '@nextcloud/dialogs'
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import NcActionButton from '@nextcloud/vue/components/NcActionButton'
import NcActions from '@nextcloud/vue/components/NcActions'
import NcActionSeparator from '@nextcloud/vue/components/NcActionSeparator'
import NcIconSvgWrapper from '@nextcloud/vue/components/NcIconSvgWrapper'
import * as actions from '../../files/actions.js'
import { menuActions } from '../../files/menu.js'
import { t } from '../../l10n.js'
import { routeTo } from '../../router.js'
import { isFavorite, setFavorite } from '../../store.js'

/**
 * A tree row's menu (its `⋯` button and its right click): files/menu.js decides which
 * actions, files/actions.js does them.
 */
const props = defineProps({
	entry: { type: Object, required: true },
	open: { type: Boolean, default: false },
})
const emit = defineEmits(['update:open'])
const router = useRouter()

const items = {
	open: [t('Open'), mdiOpenInApp],
	favorite: [t('Add to favourites'), mdiStarOutline],
	edit: [t('Open in editor'), mdiPencilOutline],
	newPage: [t('New Markdown file'), mdiFilePlusOutline],
	newFolder: [t('New folder'), mdiFolderPlusOutline],
	uploadFile: [t('Upload file'), mdiFileUploadOutline],
	uploadFolder: [t('Upload folder'), mdiFolderUploadOutline],
	rename: [t('Rename'), mdiRenameOutline],
	copyPath: [t('Copy path'), mdiContentCopy],
	copyLink: [t('Copy Markdown link'), mdiLinkVariant],
	move: [t('Move'), mdiFolderMoveOutline],
	duplicate: [t('Duplicate'), mdiContentDuplicate],
	download: [t('Download'), mdiDownload],
	properties: [t('Properties'), mdiInformationOutline],
	delete: [t('Delete'), mdiTrashCanOutline],
}

const list = computed(() => menuActions(props.entry))
const favorite = computed(() => isFavorite(props.entry.path))

/** The label and icon of an action; the favourite's say what a click does. @param {string} id */
function item(id) {
	if (id === 'favorite' && favorite.value) {
		return [t('Remove from favourites'), mdiStar]
	}
	return items[id]
}

async function toggleFavorite(path, on) {
	try {
		await setFavorite(path, on)
	} catch (e) {
		showError(t('The favourite could not be changed: {error}', { error: e.message }))
	}
}

/** @param {string} id */
function run(id) {
	const entry = props.entry
	const folder = entry.type === 'folder'
	const run = {
		open: () => router.push(routeTo(entry.path, folder ? 'folder' : 'item')),
		edit: () => router.push(routeTo(entry.path, 'item', '', { edit: null })),
		favorite: () => toggleFavorite(entry.path, !favorite.value),
		newPage: () => actions.newPage(entry.path),
		newFolder: () => actions.newFolder(entry.path),
		uploadFile: () => actions.chooseUpload(entry.path, false),
		uploadFolder: () => actions.chooseUpload(entry.path, true),
		rename: () => actions.rename(entry),
		copyPath: () => actions.copyPath(entry),
		copyLink: () => actions.copyLink(entry),
		move: () => actions.move(entry),
		duplicate: () => actions.duplicate(entry),
		download: () => actions.download(entry),
		properties: () => actions.properties(entry),
		delete: () => actions.remove(entry),
	}
	run[id]()
}
</script>

<template>
	<NcActions
		class="entry-actions"
		forceMenu
		:open="open"
		:aria-label="t('Actions of {name}', { name: entry.name })"
		@update:open="emit('update:open', $event)">
		<template v-for="(id, index) in list" :key="id ?? `separator-${index}`">
			<NcActionSeparator v-if="id === null" />
			<NcActionButton
				v-else
				closeAfterClick
				:class="`entry-actions__${id}`"
				@click="run(id)">
				<template #icon>
					<NcIconSvgWrapper :path="item(id)[1]" :size="20" />
				</template>
				{{ item(id)[0] }}
			</NcActionButton>
		</template>
	</NcActions>
</template>
