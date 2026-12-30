<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import { formatFileSize } from '@nextcloud/files'
import { getCanonicalLocale } from '@nextcloud/l10n'
import { computed, nextTick, ref, watch } from 'vue'
import NcDialog from '@nextcloud/vue/components/NcDialog'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import FolderChooser from './FolderChooser.vue'
import { api } from '../../api.js'
import { answerDialog, dialog } from '../../files/actions.js'
import { moveProblem, nameProblem, renameStart } from '../../files/names.js'
import { t } from '../../l10n.js'
import { parent } from '../../paths.js'

/**
 * The dialogs of the file actions (files/actions.js): create, rename, move, delete and
 * properties, Markdown Wiki's texts (parity M-3, M-8, M-10, B-11).
 */
const current = computed(() => dialog.current)
const name = ref('')
const folder = ref('')
const field = ref(null)
const info = ref(null)

const problems = {
	empty: () => t('Enter a name.'),
	dots: () => t('"." and ".." are not names.'),
	slash: () => t('A name cannot hold "/" or "\\".'),
	control: () => t('A name cannot hold control characters.'),
}
const problem = computed(() => {
	const reason = nameProblem(name.value)
	return reason && name.value !== '' ? problems[reason]() : ''
})

watch(current, async (value) => {
	info.value = null
	if (!value) {
		return
	}
	if (value.kind === 'create') {
		name.value = value.name ?? ''
		folder.value = value.folder
	} else if (value.kind === 'rename') {
		name.value = value.entry.name
	} else if (value.kind === 'move') {
		folder.value = parent(value.entry.path)
	} else if (value.kind === 'properties') {
		info.value = describe(value.entry)
		if (value.entry.type === 'folder') {
			count(value.entry.path)
		}
	}
	await nextTick()
	const input = field.value?.$el?.querySelector('input')
	input?.focus()
	if (value.kind === 'rename' && input) {
		input.setSelectionRange(0, renameStart(value.entry).end)
	}
})

function submit() {
	const value = current.value
	if (value.kind === 'create' || value.kind === 'rename') {
		if (nameProblem(name.value) === '') {
			answerDialog({ name: name.value, folder: folder.value })
		}
	} else if (value.kind === 'move') {
		if (!moveDisabled(folder.value)) {
			answerDialog(folder.value)
		}
	} else {
		answerDialog(true)
	}
}

/** @param {string} path */
function moveDisabled(path) {
	const reason = moveProblem(current.value.entry.path, path)
	return reason === 'self'
		? t('A folder cannot be moved into itself or one of its subfolders.')
		: reason === 'same' ? t('It is in this folder already.') : ''
}

const title = computed(() => {
	const value = current.value
	return {
		create: value?.type === 'folder' ? t('New folder') : t('New Markdown file'),
		rename: t('Rename'),
		move: t('Move'),
		delete: t('Delete'),
		properties: t('Properties'),
	}[value?.kind] ?? ''
})

const buttons = computed(() => {
	const kind = current.value?.kind
	const cancel = { label: t('Cancel'), variant: 'tertiary', callback: () => answerDialog(null) }
	if (kind === 'properties') {
		return [{ label: t('Close'), variant: 'primary', callback: () => answerDialog(null) }]
	}
	const main = {
		create: { label: t('Create'), variant: 'primary' },
		rename: { label: t('Rename'), variant: 'primary' },
		move: { label: t('Move'), variant: 'primary' },
		delete: { label: t('Delete'), variant: 'error' },
	}[kind]
	const disabled = (kind === 'create' || kind === 'rename') ? nameProblem(name.value) !== '' : kind === 'move' ? moveDisabled(folder.value) !== '' : false
	// type submit: the form's submit event answers (Enter in the name field too).
	return [cancel, { ...main, type: 'submit', disabled, callback: () => false }]
})

const dateFormat = new Intl.DateTimeFormat(getCanonicalLocale(), { dateStyle: 'medium', timeStyle: 'short' })

/** @param {object} entry a tree entry */
function describe(entry) {
	const isFolder = entry.type === 'folder'
	const extension = isFolder ? '' : (/\.([^.]+)$/.exec(entry.name)?.[1] ?? '')
	return {
		rows: [
			[t('Name'), entry.name],
			[t('Type'), isFolder ? t('Folder') : entry.kind === 'markdown' ? t('Markdown') : t('File')],
			...(extension ? [[t('Extension'), extension]] : []),
			[t('Path'), entry.path],
			[isFolder ? t('Total size') : t('Size'), formatFileSize(entry.size ?? 0)],
			...(entry.mime && !isFolder ? [[t('MIME type'), entry.mime]] : []),
			[t('Modified'), entry.mtime ? dateFormat.format(new Date(entry.mtime * 1000)) : '—'],
		],
		counts: null,
	}
}

/** The most entries counted in a folder's properties. */
const COUNT_LIMIT = 5000

/**
 * A folder's folders and files, every level, at most COUNT_LIMIT entries.
 *
 * @param {string} path
 */
async function count(path) {
	const counts = { folders: 0, files: 0, more: false }
	const queue = [path]
	try {
		while (queue.length > 0 && counts.folders + counts.files < COUNT_LIMIT) {
			const { entries } = await api.tree(queue.shift(), true)
			for (const entry of entries) {
				if (entry.type === 'folder') {
					counts.folders++
					queue.push(entry.path)
				} else {
					counts.files++
				}
			}
		}
		counts.more = queue.length > 0
	} catch {
		counts.more = true
	}
	if (info.value && current.value?.entry?.path === path) {
		info.value.counts = counts
	}
}
</script>

<template>
	<NcDialog
		v-if="current"
		:name="title"
		:buttons="buttons"
		size="normal"
		isForm
		class="file-dialog"
		@submit.prevent="submit"
		@update:open="(open) => open || answerDialog(null)">
		<template v-if="current.kind === 'create' || current.kind === 'rename'">
			<NcTextField
				ref="field"
				v-model="name"
				:label="current.kind === 'rename' ? t('New name') : current.type === 'folder' ? t('Folder name') : t('File name')"
				:error="problem !== ''"
				:helperText="problem || (current.kind === 'create' && current.type === 'page' ? t('.md is added when the name has no extension.') : '')" />
			<FolderChooser v-if="current.kind === 'create'" v-model="folder" :label="t('Create in')" />
		</template>
		<FolderChooser
			v-else-if="current.kind === 'move'"
			v-model="folder"
			:label="t('Move to')"
			:disabled="moveDisabled" />
		<template v-else-if="current.kind === 'delete'">
			<p>{{ t('Are you sure you want to delete "{name}"?', { name: current.entry.name }) }}</p>
			<p class="file-dialog__note">
				{{ current.entry.type === 'folder'
					? t('The folder and everything in it go to the trash bin, from where they can be restored.')
					: t('It goes to the trash bin, from where it can be restored.') }}
			</p>
		</template>
		<dl v-else-if="current.kind === 'properties' && info" class="file-dialog__properties">
			<template v-for="[label, value] in info.rows" :key="label">
				<dt>{{ label }}</dt>
				<dd>{{ value }}</dd>
			</template>
			<template v-if="current.entry.type === 'folder'">
				<dt>{{ t('Items') }}</dt>
				<dd v-if="info.counts">
					{{ info.counts.folders + info.counts.files }}{{ info.counts.more ? '+' : '' }}
				</dd>
				<dd v-else>
					{{ t('Counting …') }}
				</dd>
				<template v-if="info.counts">
					<dt>{{ t('Folders') }}</dt>
					<dd>{{ info.counts.folders }}{{ info.counts.more ? '+' : '' }}</dd>
					<dt>{{ t('Files') }}</dt>
					<dd>{{ info.counts.files }}{{ info.counts.more ? '+' : '' }}</dd>
				</template>
			</template>
		</dl>
	</NcDialog>
</template>

<style scoped>
.file-dialog__note {
	margin-top: 8px;
	color: var(--color-text-maxcontrast);
}

.file-dialog__properties {
	display: grid;
	grid-template-columns: max-content minmax(0, 1fr);
	gap: 6px 16px;
	margin: 0;
}

.file-dialog__properties dt,
.file-dialog__properties dd {
	margin: 0;
	padding: 0;
	line-height: 1.5;
}

.file-dialog__properties dt {
	color: var(--color-text-maxcontrast);
}

.file-dialog__properties dd {
	overflow-wrap: anywhere;
}
</style>
