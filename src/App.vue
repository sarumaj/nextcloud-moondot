<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import { emit } from '@nextcloud/event-bus'
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import NcAppContent from '@nextcloud/vue/components/NcAppContent'
import NcAppNavigation from '@nextcloud/vue/components/NcAppNavigation'
import NcContent from '@nextcloud/vue/components/NcContent'
import NcEmptyContent from '@nextcloud/vue/components/NcEmptyContent'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import FileDialogs from './components/Dialogs/FileDialogs.vue'
import UnsavedDialog from './components/Dialogs/UnsavedDialog.vue'
import FirstRun from './components/FirstRun.vue'
import FolderView from './components/FolderView.vue'
import QuickAccess from './components/Navigation/QuickAccess.vue'
import RootBlock from './components/Navigation/RootBlock.vue'
import ViewSwitch from './components/Navigation/ViewSwitch.vue'
import WikiTree from './components/Navigation/WikiTree.vue'
import PageView from './components/Page/PageView.vue'
import ResourceView from './components/ResourceView.vue'
import SearchBox from './components/Search/SearchBox.vue'
import SearchResults from './components/Search/SearchResults.vue'
import { t } from './l10n.js'
import { isPage } from './paths.js'
import { routeTo, target } from './router.js'
import { search, setQuery } from './search.js'
import { shortcutFor } from './shortcuts.js'
import { loadFolder, loadSettings, reveal, store } from './store.js'

// CodeMirror and the languages are loaded when a page is first edited.
const PageEditor = defineAsyncComponent(() => import('./components/Editor/PageEditor.vue'))

const route = useRoute()
const router = useRouter()
const current = computed(() => target(route))
const kind = computed(() => current.value.type === 'folder' ? 'folder' : isPage(current.value.path) ? 'page' : 'resource')
const editing = computed(() => 'edit' in route.query)
const selected = computed(() => kind.value === 'folder' ? '' : current.value.path)
/** The last page shown, for paths relative to it. */
const lastPage = ref('')
const loadError = ref('')
/** The search box has the focus: the recent searches show while it is empty. */
const searchFocused = ref(false)
const searching = computed(() => search.query.trim() !== '' || (searchFocused.value && search.query === ''))

watch(current, (value) => {
	if (kind.value === 'page') {
		lastPage.value = value.path
	}
	if (store.settings.root && value.path) {
		reveal(value.path, kind.value === 'folder')
	}
})

watch(() => store.settings.root, async (root) => {
	if (root) {
		await loadFolder('', true)
		if (current.value.path) {
			await reveal(current.value.path, kind.value === 'folder')
		}
		await Promise.all([...store.expanded].map((path) => loadFolder(path)))
	}
})

/**
 * A tag of the properties: its `#tag` search, in the navigation (opened on a phone, where it is
 * a drawer).
 *
 * @param {string} tag
 */
function searchTag(tag) {
	setQuery(`#${tag}`, true)
	if (window.innerWidth < 1024) {
		emit('toggle-navigation', { open: true })
	}
}

/** The page shown may be edited: its view shows the Edit button. */
const editable = () => !!document.querySelector('.page-view__edit')

/** @param {KeyboardEvent} event */
async function onKey(event) {
	const shortcut = shortcutFor(event, { editing: editing.value, page: kind.value === 'page' && editable() })
	if (!shortcut) {
		return
	}
	event.preventDefault()
	if (shortcut === 'edit') {
		router.push(routeTo(current.value.path, 'item', '', { edit: null }))
	} else if (shortcut === 'leave') {
		router.push(routeTo(current.value.path))
	} else {
		// A closed navigation (a phone's drawer, or closed by its toggle) is inert: opened first.
		if (document.querySelector('#app-navigation-vue')?.hasAttribute('inert')) {
			emit('toggle-navigation', { open: true })
			await nextTick()
		}
		document.querySelector('.search-box input')?.focus()
	}
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

onMounted(async () => {
	try {
		await loadSettings()
	} catch (error) {
		loadError.value = error.message
	}
})
</script>

<template>
	<NcContent appName="moondot">
		<NcAppNavigation :aria-label="t('Moondot folder')">
			<template v-if="store.settings.root" #search>
				<SearchBox @focus="searchFocused = $event" />
			</template>
			<RootBlock v-show="!searching" />
			<template v-if="store.settings.root">
				<SearchResults v-if="searching" :recentShown="searchFocused" @leave="searchFocused = false" />
				<template v-else>
					<ViewSwitch />
					<QuickAccess :selected="selected" />
					<WikiTree :selected="selected" />
				</template>
			</template>
		</NcAppNavigation>
		<NcAppContent>
			<NcLoadingIcon v-if="!store.ready && !loadError" :size="44" class="moondot-loading" />
			<NcEmptyContent v-else-if="loadError" :name="loadError" />
			<FirstRun v-else-if="!store.settings.root" />
			<PageEditor v-else-if="kind === 'page' && editing" :key="`edit:${current.path}`" :path="current.path" />
			<PageView
				v-else-if="kind === 'page'"
				:key="current.path"
				:path="current.path"
				@tag="searchTag" />
			<ResourceView v-else-if="kind === 'resource'" :path="current.path" :fromPage="lastPage" />
			<FolderView v-else :path="current.path" />
		</NcAppContent>
		<UnsavedDialog />
		<FileDialogs />
	</NcContent>
</template>

<style scoped>
.moondot-loading {
	margin-top: 64px;
}
</style>
