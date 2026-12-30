<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import { mdiEyeOutline, mdiPencilOutline, mdiTableOfContents, mdiViewAgendaOutline, mdiViewSplitHorizontal, mdiViewSplitVertical } from '@mdi/js'
import { showError } from '@nextcloud/dialogs'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import NcActionButton from '@nextcloud/vue/components/NcActionButton'
import NcActions from '@nextcloud/vue/components/NcActions'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcEmptyContent from '@nextcloud/vue/components/NcEmptyContent'
import NcIconSvgWrapper from '@nextcloud/vue/components/NcIconSvgWrapper'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import NcNoteCard from '@nextcloud/vue/components/NcNoteCard'
import ConflictDialog from '../Dialogs/ConflictDialog.vue'
import MarkdownContent from '../Page/MarkdownContent.vue'
import WikiBreadcrumbs from '../Page/WikiBreadcrumbs.vue'
import PropertiesPanel from '../Properties/PropertiesPanel.vue'
import CodeEditor from './CodeEditor.vue'
import FormatBar from './FormatBar.vue'
import { api, davUrl, upload } from '../../api.js'
import { attachmentMarkdown, uploadAttachment } from '../../editor/attachments.js'
import { initialLayout, LAYOUTS, panes } from '../../editor/layout.js'
import { composePage, parseProperties, propertyTypes } from '../../frontmatter/properties.js'
import { splitFrontmatter } from '../../frontmatter/split.js'
import { t } from '../../l10n.js'
import * as format from '../../markdown/format.js'
import { outline } from '../../markdown/outline.js'
import { renderMarkdown } from '../../markdown/render.js'
import { resolveWikilink } from '../../markdown/wikilinks.js'
import { countWords, describeLength } from '../../markdown/wordcount.js'
import { isPage, resolve } from '../../paths.js'
import { pageHref, routeTo } from '../../router.js'
import { changed, loadPages, store, wikiIndex } from '../../store.js'
import { unsaved } from '../../unsaved.js'

/**
 * The editor of a page (`?edit`): the formatting bar, CodeMirror and the preview in the
 * user's layout, saving with the version check and its conflict dialog, link autocomplete,
 * pasted or dropped files uploaded as attachments, and the properties panel: the editor holds
 * the body alone and the frontmatter is written back on save (all of it in the editor after
 * Edit as YAML, or when it cannot be read).
 */
const props = defineProps({
	path: { type: String, required: true },
})

const router = useRouter()
const editor = ref(null)
const previewPane = ref(null)
const loading = ref(true)
const error = ref('')
/** The page as saved (or loaded); `text` is the editor's: the body, or all in YAML mode. */
const original = ref('')
const text = ref('')
/** What the editor starts with; a new `editorKey` starts it again (no undo across). */
const initialText = ref('')
const editorKey = ref(0)

// The properties: the page as read (split, parsed), the properties now, and the YAML mode.
const split = ref(null)
const parsed = ref(null)
const properties = ref([])
const yamlMode = ref(false)
const yamlError = ref('')
let types = {}
/** The page as it would be saved. */
const composed = computed(() => (yamlMode.value ? text.value : composePage(split.value, parsed.value, properties.value, text.value)))

/**
 * The page's length, counted in its rendering again a moment after typing stops (a long page
 * takes a while); right away for the page as loaded.
 */
const length = ref(null)
let counting = null
let counted = false
watch(composed, (page) => {
	clearTimeout(counting)
	const count = () => {
		counted = page !== ''
		length.value = describeLength(countWords(renderMarkdown(page, { path: props.path, fileUrl: () => '', pageUrl: () => '', index: wikiIndex() }).html))
	}
	if (counted) {
		counting = setTimeout(count, 400)
	} else {
		count()
	}
}, { immediate: true })
onBeforeUnmount(() => clearTimeout(counting))

/**
 * Takes a page's text as the one read: its properties into the panel, its body (or all of it,
 * when its YAML cannot be read or in YAML mode) into the editor.
 *
 * @param {string} content
 * @return {string} what the editor shows
 */
function take(content) {
	original.value = content
	if (yamlMode.value) {
		return content
	}
	split.value = splitFrontmatter(content)
	parsed.value = split.value ? parseProperties(split.value.yaml, types) : null
	if (parsed.value && !parsed.value.ok) {
		yamlMode.value = true
		yamlError.value = parsed.value.error
		return content
	}
	properties.value = parsed.value ? parsed.value.properties.map((p) => ({ ...p })) : []
	return split.value ? split.value.body : content
}

/** Ctrl+S (Cmd+S) saves in the panel's fields too, as in the editor. */
function onPanelKey(event) {
	if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 's') {
		event.preventDefault()
		save()
	}
}

/** Edit as YAML: the whole page, frontmatter and all, in the editor from now on. */
async function editAsYaml() {
	const page = composed.value
	yamlMode.value = true
	initialText.value = page
	text.value = page
	editorKey.value++
	await nextTick()
	editor.value?.focus()
}
const etag = ref('')
const readOnly = ref(false)
/** '', 'saving', 'saved', 'failed' */
const status = ref('')
/** @type {import('vue').Ref<{message: string, etag: string}|null>} */
const conflict = ref(null)

/** Uploads not yet linked: their placeholders are in the text. */
const pendingUploads = ref(0)
const dirty = computed(() => composed.value !== original.value)
// A save on its way or an upload not yet linked counts as unsaved too: leaving then (or an
// undo back to the saved text meanwhile) would lose what the user did.
watch([dirty, status, pendingUploads], () => {
	unsaved.dirty = dirty.value || status.value === 'saving' || pendingUploads.value > 0
})
onBeforeUnmount(() => {
	unsaved.dirty = false
})

const statusText = computed(() => {
	if (status.value === 'saving') {
		return t('Saving…')
	}
	if (pendingUploads.value > 0) {
		return t('Uploading…')
	}
	if (status.value === 'failed') {
		return t('Save failed')
	}
	if (dirty.value) {
		return t('Unsaved changes')
	}
	return status.value === 'saved' ? t('Saved') : ''
})

// The layout is decided here, once: never by the window's width afterwards.
const start = initialLayout(store.settings.layout, window.innerWidth)
const layout = ref(start.layout)
const single = start.single
const pane = ref(start.pane)
const shown = computed(() => panes(layout.value, single, pane.value))

const layoutNames = {
	editor: [t('Editor only'), mdiPencilOutline],
	preview: [t('Preview only'), mdiEyeOutline],
	side: [t('Side by side'), mdiViewSplitVertical],
	above: [t('Editor above preview'), mdiViewSplitHorizontal],
	below: [t('Preview above editor'), mdiViewAgendaOutline],
}

/** @param {string} value */
async function chooseLayout(value) {
	layout.value = value
	store.settings.layout = value
	try {
		await api.setSettings({ layout: value })
	} catch (e) {
		showError(e.message)
	}
}

// The preview: rendered at most every 300 ms while typing, and only while it is shown.
const preview = ref({ html: '', headings: [] })
let previewTimer = null
let previewDue = 0
function renderPreview() {
	previewTimer = null
	previewDue = Date.now() + 300
	preview.value = renderMarkdown(composed.value, {
		path: props.path,
		fileUrl: (p) => davUrl(store.settings.root, p),
		pageUrl: pageHref,
		footnotes: t('Footnotes'),
		index: wikiIndex(),
	})
}
// The wiki's files for the wikilinks: the preview is drawn again once they are there.
loadPages().catch(() => {})
watch([composed, () => shown.value.preview, wikiIndex], ([, visible]) => {
	if (!visible || previewTimer) {
		return
	}
	previewTimer = setTimeout(renderPreview, Math.max(0, previewDue - Date.now()))
})
onBeforeUnmount(() => clearTimeout(previewTimer))

/** @param {string} id */
function previewHeading(id) {
	previewPane.value?.querySelector(`[id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'start' })
}

// The contents while editing: the source's headings and their lines while the editor is
// shown, else the preview's headings and their ids.
const contents = computed(() => (shown.value.editor ? outline(text.value, yamlMode.value) : preview.value.headings)
	.filter((heading) => heading.level <= 3))
/** @param {{line?: number, id?: string}} heading */
function goToHeading(heading) {
	if (shown.value.editor) {
		editor.value?.goToLine(heading.line)
	} else {
		previewHeading(heading.id)
	}
}

async function load() {
	loading.value = true
	error.value = ''
	try {
		const page = await api.page(props.path)
		types = propertyTypes(page)
		text.value = take(page.content)
		initialText.value = text.value
		etag.value = page.etag
		readOnly.value = !page.permissions?.update
		renderPreview()
	} catch (e) {
		error.value = e.message
	} finally {
		loading.value = false
	}
	await nextTick()
	editor.value?.focus()
}
load()

async function save() {
	if (!dirty.value || status.value === 'saving' || pendingUploads.value > 0 || readOnly.value) {
		return
	}
	const content = composed.value
	status.value = 'saving'
	try {
		const result = await api.savePage(props.path, content, etag.value)
		etag.value = result.etag
		original.value = content
		// The page as read stays what the properties are written against: the writer gives the
		// saved bytes again for what was saved, and the editor's text keeps its meaning (a
		// frontmatter typed into the body of a page without one stays in the body).
		status.value = 'saved'
	} catch (e) {
		if (e.status === 409 && e.data?.etag) {
			status.value = ''
			conflict.value = { message: e.message, etag: e.data.etag }
		} else {
			status.value = 'failed'
			showError(e.message)
		}
	}
}

async function overwrite() {
	if (!conflict.value) {
		return
	}
	etag.value = conflict.value.etag
	conflict.value = null
	await save()
}

async function reload() {
	conflict.value = null
	const before = composed.value
	try {
		const page = await api.page(props.path)
		if (composed.value !== before) {
			// Typed while the page was fetched: that text is not replaced unasked.
			showError(t('The page was not reloaded: it was changed while loading. Save again to choose.'))
			return
		}
		etag.value = page.etag
		const wasYaml = yamlMode.value
		const shown = take(page.content)
		if (yamlMode.value && !wasYaml) {
			// The reloaded frontmatter cannot be read: the whole page in a new editor.
			initialText.value = shown
			text.value = shown
			editorKey.value++
		} else {
			editor.value.replaceAll(shown)
		}
		status.value = ''
	} catch (e) {
		showError(e.message)
	}
}

function close() {
	router.push(routeTo(props.path))
}

/**
 * @param {string} name a function of markdown/format.js
 * @param {...unknown} args its arguments after the text and the range
 */
function applyFormat(name, ...args) {
	if (readOnly.value || !editor.value) {
		return
	}
	const { text: current, range } = editor.value.selection()
	editor.value.apply(format[name](current, range, ...args))
}

/**
 * A key binding that runs an action and takes the key.
 *
 * @param {string} key
 * @param {() => void} action
 */
function bind(key, action) {
	return {
		key,
		preventDefault: true,
		run: () => {
			action()
			return true
		},
	}
}
const keys = [
	bind('Mod-s', save),
	bind('Mod-b', () => applyFormat('toggleInline', '**')),
	bind('Mod-i', () => applyFormat('toggleInline', '*')),
	bind('Mod-k', () => applyFormat('link')),
]

// Link autocomplete: the wiki's pages, and a page's headings (cached while editing).
const headingCache = new Map()
/** The headings of a page by its wiki path ('' or the edited page: the text being edited). */
function headingsOf(target) {
	if (target === '' || target === props.path) {
		return Promise.resolve(renderMarkdown(composed.value, { path: props.path, fileUrl: () => '', pageUrl: () => '' }).headings)
	}
	if (!headingCache.has(target)) {
		headingCache.set(target, api.page(target)
			.then((page) => renderMarkdown(page.content, { path: target, fileUrl: () => '', pageUrl: () => '' }).headings)
			.catch(() => []))
	}
	return headingCache.get(target)
}
const links = {
	path: () => props.path,
	pages: () => loadPages(),
	async wikiIndex() {
		await loadPages().catch(() => {})
		return wikiIndex()
	},
	async headings(destination) {
		if (destination === '') {
			return headingsOf('')
		}
		let target
		try {
			target = resolve(props.path, decodeURIComponent(destination))
		} catch {
			return []
		}
		return target === null || !isPage(target) ? [] : headingsOf(target)
	},
	async wikiHeadings(name) {
		await loadPages().catch(() => {})
		const index = wikiIndex()
		const target = index === null ? null : resolveWikilink(name, props.path, index)
		return target === null || !isPage(target) ? [] : headingsOf(target)
	},
}

// Pasted and dropped files: a placeholder at once, the link when the upload is done.
let uploads = 0
const io = {
	createFolder: (folder) => api.createFolder(folder),
	upload: (path, file) => upload(store.settings.root, path, file),
}
/**
 * @param {File[]} files
 * @param {number} pos
 */
function onFiles(files, pos) {
	const placeholders = files.map((file) => `[${t('Uploading {name} …', { name: file.name || 'image' })}](#moondot-upload-${++uploads})`)
	editor.value.insert(pos, placeholders.join('\n'))
	pendingUploads.value += files.length
	files.forEach(async (file, i) => {
		try {
			const name = await uploadAttachment(io, props.path, file)
			editor.value?.replaceText(placeholders[i], attachmentMarkdown(name, file.type ?? ''))
		} catch (e) {
			editor.value?.replaceText(placeholders[i], '')
			showError(t('"{name}" could not be uploaded: {error}', { name: file.name, error: e.message }))
		} finally {
			pendingUploads.value--
		}
		changed()
	})
}
</script>

<template>
	<div class="page-editor">
		<header class="page-editor__toolbar">
			<WikiBreadcrumbs :path="path" />
			<div class="page-editor__actions">
				<span class="page-editor__status" role="status" :class="{ 'page-editor__status--failed': status === 'failed' }">
					{{ statusText }}
				</span>
				<span v-if="length" class="page-editor__length" :title="length.time">
					{{ length.words }}
				</span>
				<div
					v-if="single"
					class="page-editor__switch"
					role="group"
					:aria-label="t('Show')">
					<NcButton
						size="small"
						:variant="pane === 'editor' ? 'primary' : 'tertiary'"
						:aria-pressed="pane === 'editor'"
						@click="pane = 'editor'">
						{{ t('Editor') }}
					</NcButton>
					<NcButton
						size="small"
						:variant="pane === 'preview' ? 'primary' : 'tertiary'"
						:aria-pressed="pane === 'preview'"
						@click="pane = 'preview'">
						{{ t('Preview') }}
					</NcButton>
				</div>
				<NcActions
					v-else
					forceMenu
					:aria-label="t('Layout')"
					:title="t('Layout')"
					class="page-editor__layout">
					<template #icon>
						<NcIconSvgWrapper :path="layoutNames[layout][1]" />
					</template>
					<NcActionButton
						v-for="value in LAYOUTS"
						:key="value"
						type="radio"
						closeAfterClick
						:modelValue="layout"
						:value="value"
						@update:modelValue="chooseLayout">
						<template #icon>
							<NcIconSvgWrapper :path="layoutNames[value][1]" />
						</template>
						{{ layoutNames[value][0] }}
					</NcActionButton>
				</NcActions>
				<NcActions
					v-if="contents.length"
					forceMenu
					:aria-label="t('Contents')"
					:title="t('Contents')"
					class="page-editor__contents">
					<template #icon>
						<NcIconSvgWrapper :path="mdiTableOfContents" />
					</template>
					<NcActionButton
						v-for="(heading, index) in contents"
						:key="`${index}:${heading.line ?? heading.id}`"
						closeAfterClick
						:class="`page-editor__contents-level-${heading.level}`"
						@click="goToHeading(heading)">
						{{ heading.text || t('(untitled)') }}
					</NcActionButton>
				</NcActions>
				<NcButton variant="tertiary" @click="close">
					{{ t('Cancel') }}
				</NcButton>
				<NcButton
					v-if="!readOnly"
					variant="primary"
					:disabled="!dirty || status === 'saving' || pendingUploads > 0"
					@click="save">
					{{ t('Save') }}
				</NcButton>
			</div>
		</header>
		<NcLoadingIcon v-if="loading" :size="44" class="page-editor__loading" />
		<NcEmptyContent v-else-if="error" :name="error" />
		<template v-else>
			<NcNoteCard v-if="readOnly" type="info" class="page-editor__note">
				{{ t('You may only read this page.') }}
			</NcNoteCard>
			<div v-if="!yamlMode || yamlError" class="page-editor__properties" @keydown="onPanelKey">
				<PropertiesPanel
					v-if="!yamlMode"
					v-model:properties="properties"
					:editable="!readOnly"
					@editYaml="editAsYaml" />
				<NcNoteCard v-else type="warning">
					{{ t('The properties could not be read: {error}', { error: yamlError }) }}
					{{ t('The frontmatter is shown in the editor as YAML.') }}
				</NcNoteCard>
			</div>
			<FormatBar v-if="shown.editor && !readOnly" @format="applyFormat" />
			<div
				class="page-editor__panes"
				:class="[`page-editor__panes--${shown.direction}`, { 'page-editor__panes--preview-first': shown.previewFirst, 'page-editor__panes--two': shown.editor && shown.preview }]">
				<div v-show="shown.editor" class="page-editor__editor">
					<CodeEditor
						:key="editorKey"
						ref="editor"
						:initial="initialText"
						:readOnly="readOnly"
						:label="t('Write the page in Markdown')"
						:links="links"
						:keys="keys"
						:onEscape="() => (close(), true)"
						:onFiles="onFiles"
						@change="(value) => (text = value)" />
				</div>
				<div
					v-if="shown.preview"
					ref="previewPane"
					class="page-editor__preview"
					:aria-label="t('Preview')">
					<MarkdownContent :html="preview.html" @heading="previewHeading" />
				</div>
			</div>
		</template>
		<ConflictDialog
			v-if="conflict"
			:message="conflict.message"
			@overwrite="overwrite"
			@reload="reload"
			@close="conflict = null" />
	</div>
</template>

<style scoped>
.page-editor {
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
}

.page-editor__toolbar {
	display: flex;
	flex: 0 0 auto;
	gap: 8px;
	align-items: center;
	min-height: var(--header-height, 50px);
	padding: 4px 8px 4px calc(var(--default-clickable-area, 34px) + 12px);
	border-bottom: 1px solid var(--color-border);
	background: var(--color-main-background);
}

.page-editor__actions {
	display: flex;
	flex: 0 0 auto;
	gap: 4px;
	align-items: center;
	margin-inline-start: auto;
}

.page-editor__status {
	padding: 0 8px;
	color: var(--color-text-maxcontrast);
	white-space: nowrap;
}

.page-editor__length {
	padding: 0 8px;
	color: var(--color-text-maxcontrast);
	white-space: nowrap;
}

.page-editor__status--failed {
	color: var(--color-error-text, var(--color-error));
}

.page-editor__switch {
	display: flex;
	gap: 2px;
}

.page-editor__loading {
	margin-top: 64px;
}

.page-editor__note {
	margin: 8px 16px;
}

.page-editor__properties {
	flex: 0 1 auto;
	max-height: 40vh;
	padding: 0 16px;
	overflow: auto;
}

.page-editor__properties :deep(.properties) {
	margin-bottom: 0;
	border-bottom: none;
}

.page-editor__panes {
	display: flex;
	flex: 1 1 auto;
	min-height: 0;
}

.page-editor__panes--column {
	flex-direction: column;
}

.page-editor__panes--row {
	flex-direction: row;
}

.page-editor__panes--preview-first {
	flex-direction: column-reverse;
}

.page-editor__editor,
.page-editor__preview {
	flex: 1 1 0;
	min-width: 0;
	min-height: 0;
	overflow: auto;
}

.page-editor__panes--two.page-editor__panes--row .page-editor__preview {
	border-inline-start: 1px solid var(--color-border);
}

.page-editor__panes--two.page-editor__panes--column .page-editor__preview {
	border-top: 1px solid var(--color-border);
}

.page-editor__panes--two.page-editor__panes--preview-first .page-editor__preview {
	border-top: none;
	border-bottom: 1px solid var(--color-border);
}

.page-editor__preview {
	padding: 16px 24px 48px;
}

.page-editor__contents-level-2 :deep(.action-button__text) {
	padding-inline-start: 12px;
}

.page-editor__contents-level-3 :deep(.action-button__text) {
	padding-inline-start: 24px;
}

@media (max-width: 800px) {
	.page-editor__toolbar {
		flex-wrap: wrap;
	}

	/* The row is for the status and Save; the length shows in the view. */
	.page-editor__length {
		display: none;
	}

	/* One row on a phone: the status gives way (cut with an ellipsis), never Save. */
	.page-editor__actions {
		flex: 1 1 100%;
		justify-content: flex-end;
		min-width: 0;
		/* Its own row under the breadcrumbs: the room the navigation's toggle keeps is free. */
		margin-inline-start: calc(-1 * (var(--default-clickable-area, 34px) + 4px));
	}

	.page-editor__actions > :not(.page-editor__status) {
		flex-shrink: 0;
	}

	.page-editor__status {
		flex: 0 1 auto;
		min-width: 0;
		overflow: hidden;
		padding: 0 4px;
		text-overflow: ellipsis;
	}

	.page-editor__preview {
		padding: 12px 16px 32px;
	}
}
</style>
