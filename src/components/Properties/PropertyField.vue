<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import { mdiClose } from '@mdi/js'
import { getCanonicalLocale } from '@nextcloud/l10n'
import { computed, ref } from 'vue'
import NcIconSvgWrapper from '@nextcloud/vue/components/NcIconSvgWrapper'
import { LIST_TYPES } from '../../frontmatter/properties.js'
import { t } from '../../l10n.js'

/**
 * One property's value: shown (tags as chips that search for the tag, dates in the user's
 * locale), or a field for its type in the editor. YAML the fields cannot show stays read-only.
 */
const props = defineProps({
	/** @type {import('vue').PropType<import('../../frontmatter/properties.js').Property>} */
	property: { type: Object, required: true },
	editable: { type: Boolean, default: false },
})
const emit = defineEmits(['update:value', 'tag'])

const isList = computed(() => LIST_TYPES.includes(props.property.type))
const items = computed(() => (Array.isArray(props.property.value) ? props.property.value : []))
const label = computed(() => props.property.key)

/** A tag without the `#` Obsidian allows in front of it. */
const bare = (tag) => tag.replace(/^#/, '')

function locale() {
	try {
		return getCanonicalLocale()
	} catch {
		return undefined
	}
}

const display = computed(() => {
	const { type, value } = props.property
	if (value === null || value === '') {
		return ''
	}
	if (type === 'date' || type === 'datetime') {
		const [y, m, d, hh = 0, mm = 0, ss = 0] = String(value).split(/[-T:]/).map(Number)
		const date = new Date(y, m - 1, d, hh, mm, Math.floor(ss))
		if (Number.isNaN(date.getTime())) {
			return String(value)
		}
		return type === 'date'
			? date.toLocaleDateString(locale(), { dateStyle: 'medium' })
			: date.toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short' })
	}
	return String(value)
})

// The list fields: a chip per item, a text field that adds one at Enter or a comma.
const draft = ref('')
function addDraft() {
	let parts = draft.value.split(',').map((part) => part.trim()).filter(Boolean)
	if (props.property.type === 'tags') {
		parts = parts.flatMap((part) => part.split(/\s+/)).map(bare).filter(Boolean)
	}
	draft.value = ''
	const added = parts.filter((part, i) => !items.value.includes(part) && parts.indexOf(part) === i)
	if (added.length) {
		emit('update:value', [...items.value, ...added])
	}
}
function onListKey(event) {
	if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
		// Saving: the item typed counts (the key goes on to the editor's Ctrl+S).
		addDraft()
	} else if (event.key === 'Enter' || event.key === ',') {
		event.preventDefault()
		addDraft()
	} else if (event.key === 'Backspace' && draft.value === '' && items.value.length) {
		emit('update:value', items.value.slice(0, -1))
	}
}
/** @param {number} index */
function removeItem(index) {
	emit('update:value', items.value.filter((_, i) => i !== index))
}

/** @param {Event} event */
function onNumber(event) {
	const text = event.target.value
	emit('update:value', text.trim() === '' || !Number.isFinite(Number(text)) ? null : Number(text))
}

const multiline = computed(() => typeof props.property.value === 'string' && props.property.value.includes('\n'))
</script>

<template>
	<pre v-if="property.readOnly" class="property__yaml" :title="t('Only the YAML can show this property: Edit as YAML changes it.')">{{ property.value }}</pre>

	<!-- The view -->
	<template v-else-if="!editable">
		<ul v-if="isList" class="property__chips">
			<li v-for="item in items" :key="item">
				<button
					v-if="property.type === 'tags'"
					type="button"
					class="property__chip property__chip--tag"
					:title="t('Search for #{tag}', { tag: bare(item) })"
					@click="emit('tag', bare(item))">
					#{{ bare(item) }}
				</button>
				<span v-else class="property__chip">{{ item }}</span>
			</li>
		</ul>
		<input
			v-else-if="property.type === 'checkbox'"
			type="checkbox"
			class="property__checkbox"
			:checked="property.value === true"
			:aria-label="label"
			disabled>
		<span v-else class="property__text" :class="{ 'property__text--multiline': multiline }">{{ display }}</span>
	</template>

	<!-- The editor -->
	<div v-else-if="isList" class="property__list-field">
		<ul class="property__chips">
			<li v-for="(item, index) in items" :key="item" class="property__chip">
				<span>{{ property.type === 'tags' ? `#${bare(item)}` : item }}</span>
				<button
					type="button"
					class="property__chip-remove"
					:aria-label="t('Remove {item}', { item })"
					@click="removeItem(index)">
					<NcIconSvgWrapper :path="mdiClose" :size="14" inline />
				</button>
			</li>
		</ul>
		<input
			v-model="draft"
			class="property__list-input"
			:aria-label="label"
			:placeholder="t('Add')"
			@keydown="onListKey"
			@blur="addDraft">
	</div>
	<input
		v-else-if="property.type === 'checkbox'"
		type="checkbox"
		class="property__checkbox"
		:checked="property.value === true"
		:aria-label="label"
		@change="emit('update:value', $event.target.checked)">
	<input
		v-else-if="property.type === 'number'"
		type="number"
		step="any"
		class="property__input"
		:value="property.value ?? ''"
		:aria-label="label"
		@input="onNumber">
	<input
		v-else-if="property.type === 'date'"
		type="date"
		class="property__input"
		:value="property.value"
		:aria-label="label"
		@input="emit('update:value', $event.target.value)">
	<input
		v-else-if="property.type === 'datetime'"
		type="datetime-local"
		step="1"
		class="property__input"
		:value="property.value"
		:aria-label="label"
		@input="emit('update:value', $event.target.value)">
	<textarea
		v-else-if="multiline"
		class="property__input property__textarea"
		:value="property.value"
		:aria-label="label"
		rows="3"
		@input="emit('update:value', $event.target.value)" />
	<input
		v-else
		type="text"
		class="property__input"
		:value="property.value ?? ''"
		:aria-label="label"
		@input="emit('update:value', $event.target.value)">
</template>

<style scoped>
.property__yaml {
	margin: 0;
	padding: 4px 8px;
	overflow-x: auto;
	border-radius: var(--border-radius);
	background: var(--color-background-dark);
	font-family: var(--font-face-monospace, monospace);
	font-size: 0.9em;
	white-space: pre;
}

.property__chips {
	display: flex;
	flex-wrap: wrap;
	gap: 4px;
	margin: 0;
	padding: 0;
	list-style: none;
}

.property__chip {
	display: inline-flex;
	align-items: center;
	gap: 2px;
	max-width: 100%;
	min-height: 28px;
	margin: 0;
	padding: 0 8px;
	border: none;
	border-radius: var(--border-radius-pill, 14px);
	background: var(--color-background-dark);
	color: var(--color-main-text);
	font-size: 0.95em;
	overflow-wrap: anywhere;
}

.property__chip--tag {
	background: var(--color-primary-element-light);
	color: var(--color-primary-element-light-text);
	cursor: pointer;
}

.property__chip--tag:hover,
.property__chip--tag:focus-visible {
	background: var(--color-primary-element-light-hover);
}

.property__chip-remove {
	display: inline-flex;
	flex: 0 0 auto;
	align-items: center;
	justify-content: center;
	width: 22px;
	min-width: 22px;
	height: 22px;
	min-height: 22px;
	margin: 0 -4px 0 0;
	padding: 0;
	border: none;
	border-radius: 50%;
	background: none;
	cursor: pointer;
}

.property__chip-remove:hover {
	background: var(--color-background-darker);
}

.property__list-field {
	display: flex;
	flex-wrap: wrap;
	gap: 4px;
	align-items: center;
}

.property__list-input {
	flex: 1 1 120px;
	min-width: 80px;
	margin: 0;
}

.property__input {
	width: 100%;
	max-width: 480px;
	margin: 0;
}

.property__textarea {
	min-height: 64px;
	resize: vertical;
}

.property__checkbox {
	width: 18px;
	height: 18px;
	margin: 0;
	accent-color: var(--color-primary-element);
}

.property__text {
	overflow-wrap: anywhere;
}

.property__text--multiline {
	white-space: pre-wrap;
}
</style>
