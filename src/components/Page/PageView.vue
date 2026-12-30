<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcEmptyContent from '@nextcloud/vue/components/NcEmptyContent'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import PropertiesPanel from '../Properties/PropertiesPanel.vue'
import MarkdownContent from './MarkdownContent.vue'
import PrevNext from './PrevNext.vue'
import TableOfContents from './TableOfContents.vue'
import WikiBreadcrumbs from './WikiBreadcrumbs.vue'
import { api, davUrl } from '../../api.js'
import { parseProperties, propertyTypes } from '../../frontmatter/properties.js'
import { splitFrontmatter } from '../../frontmatter/split.js'
import { t } from '../../l10n.js'
import { renderMarkdown, tableOfContents, withoutTitleHeading } from '../../markdown/render.js'
import { basename, pageTitle } from '../../paths.js'
import { pageHref, routeTo } from '../../router.js'
import { loadPages, store, wikiIndex } from '../../store.js'

/** A page: its toolbar, title, rendered content, table of contents and previous/next. */
const props = defineProps({
	path: { type: String, required: true },
})

const emit = defineEmits(['tag'])
const route = useRoute()
const page = ref(null)
const loading = ref(true)
const error = ref('')
const tocShown = ref(localStorage.getItem('moondot:toc') !== 'hidden')
const activeHeading = ref('')
const body = ref(null)
let scroller = null

const rendered = computed(() => page.value
	? withoutTitleHeading(renderMarkdown(page.value.content, {
			path: props.path,
			fileUrl: (p) => davUrl(store.settings.root, p),
			pageUrl: pageHref,
			footnotes: t('Footnotes'),
			index: wikiIndex(),
		}), pageTitle(basename(props.path)))
	: { html: '', headings: [] })
const toc = computed(() => tableOfContents(rendered.value.headings))

// The properties, with the types the vault recorded (the API reads them).
const properties = computed(() => {
	const split = page.value ? splitFrontmatter(page.value.content) : null
	return split ? parseProperties(split.yaml, propertyTypes(page.value)) : { ok: true, properties: [] }
})

async function load() {
	loading.value = true
	error.value = ''
	try {
		// The wiki's files too (once): a page with wikilinks waits for them, so its links are
		// found at the first render.
		const files = loadPages().catch(() => null)
		const loaded = await api.page(props.path)
		if (loaded.content.includes('[[')) {
			await files
		}
		page.value = loaded
	} catch (e) {
		page.value = null
		error.value = e.message
	} finally {
		loading.value = false
	}
	await nextTick()
	scrollToHash()
}

function scrollToHash() {
	const id = decodeURIComponent(route.hash.slice(1))
	if (id) {
		goTo(id, false)
	} else {
		scroller?.scrollTo?.({ top: 0 })
	}
}

/**
 * Scrolls a heading to the top, opening the folded callouts around it; Mermaid may still grow
 * the page, so once more after it.
 */
function goTo(id, push = true) {
	const element = document.getElementById(id)
	if (!element) {
		return
	}
	for (let fold = element.closest('details'); fold; fold = fold.parentElement?.closest('details')) {
		fold.open = true
	}
	element.scrollIntoView({ block: 'start' })
	activeHeading.value = id
	if (push && route.hash !== `#${id}`) {
		history.replaceState(history.state, '', `#${encodeURIComponent(id)}`)
	}
	setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }), 400)
}

function toggleToc() {
	tocShown.value = !tocShown.value
	localStorage.setItem('moondot:toc', tocShown.value ? 'shown' : 'hidden')
}

/**
 * The heading being read: the last h1 to h3 whose top is above the view's upper part; headings
 * in closed callouts are not shown, so not counted.
 */
function onScroll() {
	const top = (scroller?.getBoundingClientRect?.().top ?? 0) + 60
	let current = ''
	for (const heading of toc.value) {
		const element = document.getElementById(heading.id)
		if (element && element.getClientRects().length > 0 && element.getBoundingClientRect().top <= top) {
			current = heading.id
		}
	}
	activeHeading.value = current
}

function findScroller(element) {
	for (let node = element?.parentElement; node; node = node.parentElement) {
		const overflow = getComputedStyle(node).overflowY
		if (overflow === 'auto' || overflow === 'scroll') {
			return node
		}
	}
	return window
}

onMounted(() => {
	scroller = findScroller(body.value)
	scroller.addEventListener('scroll', onScroll, { passive: true })
	// A callout folded or unfolded shows or hides its headings ("toggle" does not bubble).
	body.value?.addEventListener('toggle', onScroll, true)
})
onBeforeUnmount(() => scroller?.removeEventListener('scroll', onScroll))
watch(() => props.path, load, { immediate: true })
watch(() => route.hash, scrollToHash)

defineExpose({ page, reload: load })
</script>

<template>
	<div ref="body" class="page-view">
		<header class="page-view__toolbar">
			<WikiBreadcrumbs :path="path" />
			<div class="page-view__actions">
				<NcButton
					v-if="toc.length"
					variant="tertiary"
					class="page-view__toc-toggle"
					:aria-pressed="tocShown"
					@click="toggleToc">
					{{ tocShown ? t('Hide contents') : t('Show contents') }}
				</NcButton>
				<NcButton
					v-if="page?.permissions?.update"
					variant="primary"
					class="page-view__edit"
					aria-keyshortcuts="E"
					:to="routeTo(path, 'item', '', { edit: null })">
					{{ t('Edit') }}
				</NcButton>
				<slot name="actions" :page="page" />
			</div>
		</header>
		<div class="page-view__scroll">
			<NcLoadingIcon v-if="loading && !page" :size="44" class="page-view__loading" />
			<NcEmptyContent v-else-if="error" :name="error" />
			<div v-else-if="page" class="page-view__layout" :class="{ 'page-view__layout--toc': tocShown && toc.length }">
				<div class="page-view__main">
					<h1 :id="rendered.titleId" class="page-view__title">
						{{ pageTitle(basename(path)) }}
					</h1>
					<PropertiesPanel
						:properties="properties.properties"
						:error="properties.ok ? '' : properties.error"
						@tag="(tag) => emit('tag', tag)" />
					<slot name="beforeContent" :page="page" />
					<MarkdownContent :html="rendered.html" @heading="goTo" />
					<PrevNext :path="path" />
				</div>
				<aside v-if="tocShown && toc.length" class="page-view__toc">
					<TableOfContents :headings="toc" :active="activeHeading" @go="goTo" />
				</aside>
			</div>
		</div>
	</div>
</template>

<style scoped>
.page-view__toolbar {
	position: sticky;
	top: 0;
	z-index: 10;
	display: flex;
	gap: 8px;
	align-items: center;
	min-height: var(--header-height, 50px);
	padding: 4px 8px 4px calc(var(--default-clickable-area, 34px) + 12px);
	border-bottom: 1px solid var(--color-border);
	background: var(--color-main-background);
}

.page-view__actions {
	display: flex;
	flex: 0 0 auto;
	flex-wrap: wrap;
	gap: 4px;
	align-items: center;
}

.page-view__scroll {
	padding: 24px 48px 48px;
}

.page-view__loading {
	margin-top: 64px;
}

.page-view__layout {
	display: block;
	max-width: 1200px;
	margin: 0 auto;
}

.page-view__layout--toc {
	display: grid;
	grid-template-columns: minmax(0, 1fr) 240px;
	gap: 32px;
}

.page-view__main {
	min-width: 0;
}

.page-view__title {
	margin: 0 0 16px;
	font-size: 2em;
	font-weight: normal;
	overflow-wrap: anywhere;
}

@media (max-width: 1023px) {
	.page-view__layout--toc {
		display: block;
	}

	.page-view__toc,
	.page-view__toc-toggle {
		display: none;
	}
}

@media (max-width: 800px) {
	.page-view__scroll {
		padding: 16px;
	}
}
</style>
