<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { newPage } from '../../files/actions.js'
import { freeSvgImages, highlightCode, loadSvgImages, renderDiagrams, renderMath } from '../../markdown/enhance.js'
import { basename, pageTitle, parent } from '../../paths.js'
import { routeTo } from '../../router.js'
import { store } from '../../store.js'

/**
 * A rendered page (HTML from markdown/render.js, already sanitised): code highlighted,
 * math drawn, diagrams drawn (again when Nextcloud's theme switches); links to pages open in
 * the app, '#heading' links scroll; a wikilink to a page not written yet offers to create it.
 */
const props = defineProps({
	html: { type: String, required: true },
	cssclasses: { type: Array, default: () => [] },
})
const emit = defineEmits(['heading'])
const router = useRouter()
const article = ref(null)
let observer = null

async function enhance() {
	await nextTick()
	// The element of this render: the page may be left while a library loads.
	const root = article.value
	if (root) {
		await Promise.all([highlightCode(root), loadSvgImages(root), renderMath(root)])
		await renderDiagrams(root)
	}
}

function click(event) {
	const link = event.target.closest?.('a')
	if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) {
		return
	}
	const href = link.getAttribute('href') ?? ''
	if (link.dataset.page && link.classList.contains('moondot-wikilink--new')) {
		event.preventDefault()
		// A folder the link names that holds no page may not exist: the dialog starts elsewhere.
		const folder = parent(link.dataset.page)
		const known = folder === '' || (store.pages ?? []).some((page) => page.startsWith(`${folder}/`))
		newPage(known ? folder : store.currentFolder, pageTitle(basename(link.dataset.page)))
	} else if (link.dataset.page) {
		event.preventDefault()
		const hash = link.dataset.heading ? `#${link.dataset.heading}` : ''
		router.push(routeTo(link.dataset.page, 'item', hash))
	} else if (href.startsWith('#')) {
		event.preventDefault()
		emit('heading', decodeURIComponent(href.slice(1)))
	}
}

onMounted(() => {
	enhance()
	// Nextcloud switches the theme by the body's data-themes and its class.
	observer = new MutationObserver(() => article.value && renderDiagrams(article.value))
	observer.observe(document.body, { attributes: true, attributeFilter: ['data-themes', 'class'] })
})
onBeforeUnmount(() => {
	observer?.disconnect()
	if (article.value) {
		freeSvgImages(article.value)
	}
})
watch(() => props.html, enhance)
</script>

<template>
	<!-- The HTML is sanitised by markdown/render.js. -->
	<!-- eslint-disable vue/no-v-html -->
	<article
		ref="article"
		class="moondot-markdown"
		:data-cssclasses="cssclasses.join(' ') || undefined"
		@click="click"
		v-html="html" />
	<!-- eslint-enable vue/no-v-html -->
</template>
