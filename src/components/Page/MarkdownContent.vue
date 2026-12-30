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
 * With `tasks`, the task lists' check boxes can be ticked: each change is told as `task`
 * ({index, checked}); while `busy` (the parent writes the page) other changes are refused, and
 * afterwards the boxes show the page again (its new HTML, or the old one after a failure).
 * Opened callouts and the focused box stay so when the HTML changes.
 */
const props = defineProps({
	html: { type: String, required: true },
	cssclasses: { type: Array, default: () => [] },
	tasks: { type: Boolean, default: false },
	busy: { type: Boolean, default: false },
})
const emit = defineEmits(['heading', 'task'])
const router = useRouter()
const article = ref(null)
let observer = null

async function enhance() {
	await nextTick()
	applyTasks()
	restore()
	// The element of this render: the page may be left while a library loads.
	const root = article.value
	if (root) {
		await Promise.all([highlightCode(root), loadSvgImages(root), renderMath(root)])
		await renderDiagrams(root)
	}
}

/** The task boxes, named by their item's text (without its nested lists), shown as the page has them. */
function applyTasks() {
	const boxes = article.value ? [...article.value.querySelectorAll('input.moondot-task')] : []
	boxes.forEach((box, index) => {
		box.checked = box.defaultChecked
		box.disabled = !props.tasks
		box.dataset.task = String(index)
		const item = box.closest('li')?.cloneNode(true)
		item?.querySelectorAll('ul, ol, input').forEach((child) => child.remove())
		const name = item?.textContent.trim().replace(/\s+/g, ' ')
		if (name) {
			box.setAttribute('aria-label', name)
		}
	})
}

function change(event) {
	const box = event.target
	if (!box.matches?.('input.moondot-task[data-task]')) {
		return
	}
	if (props.busy) {
		box.checked = !box.checked
		return
	}
	emit('task', { index: Number(box.dataset.task), checked: box.checked })
}

/** What the reader changed in the rendered page, kept when the HTML is rendered again. */
let kept = null

function keep() {
	const root = article.value
	if (!root) {
		return
	}
	const focused = root.contains(document.activeElement) ? document.activeElement : null
	kept = {
		folds: [...root.querySelectorAll('details')].map((fold) => fold.open),
		box: focused?.matches('input.moondot-task') ? focused.dataset.task : undefined,
	}
}

/** Restores `kept` when the page has the same callouts (the same page, written). */
function restore() {
	const root = article.value
	const was = kept
	kept = null
	if (!root || !was) {
		return
	}
	const folds = [...root.querySelectorAll('details')]
	if (folds.length === was.folds.length) {
		folds.forEach((fold, i) => {
			fold.open = was.folds[i]
		})
	}
	if (was.box !== undefined) {
		root.querySelector(`input.moondot-task[data-task="${was.box}"]`)?.focus()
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
// Before the new HTML replaces the old.
watch(() => props.html, keep, { flush: 'pre' })
watch(() => props.html, enhance)
watch(() => props.tasks, applyTasks)
// A write that failed leaves the HTML as it was: the boxes show the page again.
watch(() => props.busy, (busy) => busy || applyTasks())
</script>

<template>
	<!-- The HTML is sanitised by markdown/render.js. -->
	<!-- eslint-disable vue/no-v-html -->
	<article
		ref="article"
		class="moondot-markdown"
		:data-cssclasses="cssclasses.join(' ') || undefined"
		@click="click"
		@change="change"
		v-html="html" />
	<!-- eslint-enable vue/no-v-html -->
</template>
