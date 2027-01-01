<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import { computed } from 'vue'
import NcBreadcrumb from '@nextcloud/vue/components/NcBreadcrumb'
import NcBreadcrumbs from '@nextcloud/vue/components/NcBreadcrumbs'
import { t } from '../../l10n.js'
import { routeTo } from '../../router.js'
import { store } from '../../store.js'

/** The root, the folders and the item; each folder opens its folder view. */
const props = defineProps({
	path: { type: String, required: true },
	/** Whether the path is a folder (its own crumb then also links). */
	folder: { type: Boolean, default: false },
})

const crumbs = computed(() => {
	const parts = props.path === '' ? [] : props.path.split('/')
	return parts.map((name, i) => ({
		name,
		path: parts.slice(0, i + 1).join('/'),
		last: i === parts.length - 1,
	}))
})
</script>

<template>
	<NcBreadcrumbs class="wiki-breadcrumbs" :aria-label="t('Location')">
		<NcBreadcrumb :name="store.settings.rootName || t('Moondot folder')" :to="routeTo('', 'folder')" />
		<NcBreadcrumb
			v-for="crumb in crumbs"
			:key="crumb.path"
			:name="crumb.name"
			:title="crumb.name"
			:to="crumb.last && !folder ? undefined : routeTo(crumb.path, 'folder')" />
	</NcBreadcrumbs>
</template>

<style scoped>
.wiki-breadcrumbs {
	flex: 1 1 auto;
	min-width: 0;
}
</style>
