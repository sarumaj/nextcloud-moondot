<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import { mdiChevronDown, mdiChevronRight, mdiCodeBraces, mdiPlus } from '@mdi/js'
import { computed, nextTick, ref } from 'vue'
import NcActionButton from '@nextcloud/vue/components/NcActionButton'
import NcActions from '@nextcloud/vue/components/NcActions'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcIconSvgWrapper from '@nextcloud/vue/components/NcIconSvgWrapper'
import NcNoteCard from '@nextcloud/vue/components/NcNoteCard'
import PropertyField from './PropertyField.vue'
import { convertValue, defaultValue, TYPES } from '../../frontmatter/properties.js'
import { t } from '../../l10n.js'
import { typeNames } from './types.js'

/**
 * The page's properties (Obsidian's frontmatter) above the page, collapsible: their values in
 * the view, a field per type in the editor with Add property, a menu per property (its type,
 * Remove) and Edit as YAML.
 */
const props = defineProps({
	/** @type {import('vue').PropType<import('../../frontmatter/properties.js').Property[]>} */
	properties: { type: Array, required: true },
	editable: { type: Boolean, default: false },
	/** Why the YAML could not be read ('' when it could). */
	error: { type: String, default: '' },
})
const emit = defineEmits(['update:properties', 'tag', 'editYaml'])

const open = ref(localStorage.getItem('moondot:properties') !== 'hidden')
function toggle() {
	open.value = !open.value
	localStorage.setItem('moondot:properties', open.value ? 'shown' : 'hidden')
}

const shown = computed(() => props.error !== '' || props.properties.length > 0 || props.editable)

/** @param {number} index @param {unknown} value */
function setValue(index, value) {
	emit('update:properties', props.properties.map((p, i) => (i === index ? { ...p, value } : p)))
}

/** @param {number} index @param {string} type */
function setType(index, type) {
	emit('update:properties', props.properties.map((p, i) => (i === index ? { ...p, type, value: convertValue(p.value, type) } : p)))
}

/** @param {number} index */
function remove(index) {
	emit('update:properties', props.properties.filter((_, i) => i !== index))
}

// Add property: a name and a type.
const adding = ref(false)
const newName = ref('')
const newType = ref('text')
const nameInput = ref(null)
const nameError = computed(() => {
	const name = newName.value.trim()
	if (name === '') {
		return ''
	}
	return props.properties.some((p) => p.key === name) ? t('A property with this name exists.') : ''
})

async function startAdding() {
	adding.value = true
	open.value = true
	newName.value = ''
	newType.value = 'text'
	await nextTick()
	nameInput.value?.focus()
}

function add() {
	const name = newName.value.trim()
	if (name === '' || nameError.value) {
		return
	}
	emit('update:properties', [...props.properties, { key: name, type: newType.value, value: defaultValue(newType.value) }])
	adding.value = false
}
</script>

<template>
	<section v-if="shown" class="properties" :aria-label="t('Properties')">
		<div class="properties__header">
			<button
				type="button"
				class="properties__toggle"
				:aria-expanded="open"
				@click="toggle">
				<NcIconSvgWrapper :path="open ? mdiChevronDown : mdiChevronRight" :size="20" />
				<span>{{ t('Properties') }}</span>
			</button>
			<NcActions
				v-if="editable"
				forceMenu
				:aria-label="t('Properties menu')"
				class="properties__menu">
				<NcActionButton closeAfterClick @click="emit('editYaml')">
					<template #icon>
						<NcIconSvgWrapper :path="mdiCodeBraces" />
					</template>
					{{ t('Edit as YAML') }}
				</NcActionButton>
			</NcActions>
		</div>
		<template v-if="open">
			<NcNoteCard v-if="error" type="warning" class="properties__error">
				{{ t('The properties could not be read: {error}', { error }) }}
			</NcNoteCard>
			<dl v-if="properties.length" class="properties__list">
				<div
					v-for="(property, index) in properties"
					:key="property.key"
					class="properties__row"
					:data-key="property.key">
					<dt class="properties__name">
						<NcIconSvgWrapper :path="typeNames[property.type][1]" :size="16" class="properties__type-icon" />
						<span :title="property.key">{{ property.key }}</span>
					</dt>
					<dd class="properties__value">
						<PropertyField
							:property="property"
							:editable="editable"
							@update:value="(value) => setValue(index, value)"
							@tag="(tag) => emit('tag', tag)" />
					</dd>
					<NcActions
						v-if="editable"
						forceMenu
						:aria-label="t('Menu of {name}', { name: property.key })"
						class="properties__row-menu">
						<template v-if="!property.readOnly">
							<NcActionButton
								v-for="type in TYPES"
								:key="type"
								type="radio"
								closeAfterClick
								:modelValue="property.type"
								:value="type"
								@update:modelValue="(value) => setType(index, value)">
								{{ typeNames[type][0] }}
							</NcActionButton>
						</template>
						<NcActionButton closeAfterClick @click="remove(index)">
							{{ t('Remove property') }}
						</NcActionButton>
					</NcActions>
				</div>
			</dl>
			<form v-if="editable && adding" class="properties__add" @submit.prevent="add">
				<input
					ref="nameInput"
					v-model="newName"
					class="properties__add-name"
					:aria-label="t('Property name')"
					:placeholder="t('Property name')"
					:aria-invalid="!!nameError"
					@keydown.escape.stop.prevent="adding = false">
				<select v-model="newType" class="properties__add-type" :aria-label="t('Type')">
					<option v-for="type in TYPES" :key="type" :value="type">
						{{ typeNames[type][0] }}
					</option>
				</select>
				<NcButton type="submit" variant="primary" :disabled="!newName.trim() || !!nameError">
					{{ t('Add') }}
				</NcButton>
				<NcButton variant="tertiary" @click="adding = false">
					{{ t('Cancel') }}
				</NcButton>
				<p v-if="nameError" class="properties__add-error">
					{{ nameError }}
				</p>
			</form>
			<NcButton
				v-else-if="editable"
				variant="tertiary"
				size="small"
				class="properties__add-button"
				@click="startAdding">
				<template #icon>
					<NcIconSvgWrapper :path="mdiPlus" :size="20" />
				</template>
				{{ t('Add property') }}
			</NcButton>
		</template>
	</section>
</template>

<style scoped>
.properties {
	margin: 0 0 16px;
	padding: 4px 0 8px;
	border-bottom: 1px solid var(--color-border);
}

.properties__header {
	display: flex;
	align-items: center;
	gap: 4px;
}

.properties__toggle {
	display: inline-flex;
	align-items: center;
	gap: 4px;
	min-height: var(--default-clickable-area, 34px);
	margin: 0;
	padding: 0 8px 0 0;
	border: none;
	background: none;
	color: var(--color-text-maxcontrast);
	font-weight: bold;
	cursor: pointer;
}

.properties__list {
	display: grid;
	grid-template-columns: minmax(100px, max-content) minmax(0, 1fr) auto;
	gap: 2px 12px;
	align-items: center;
	margin: 0 0 4px;
}

.properties__row {
	display: contents;
}

.properties__name {
	display: flex;
	align-items: center;
	gap: 6px;
	min-width: 0;
	max-width: 220px;
	color: var(--color-text-maxcontrast);
}

.properties__name span {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.properties__type-icon {
	flex: 0 0 auto;
	/* Nextcloud's icon wrapper is a clickable area's size by default. */
	width: 16px;
	min-width: 16px;
	height: 16px;
	min-height: 16px;
}

.properties__name,
.properties__value {
	min-height: 32px;
	margin: 0;
	padding: 0;
	line-height: 1.4;
}

.properties__value {
	display: flex;
	align-items: center;
	min-width: 0;
}

.properties__value > :deep(*) {
	flex: 1 1 auto;
	min-width: 0;
}

.properties__value > :deep(input[type=checkbox]) {
	flex: 0 0 auto;
}

.properties__row:not(:has(.properties__row-menu)) .properties__value {
	grid-column: 2 / 4;
}

.properties__add {
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
	align-items: center;
	margin: 8px 0 0;
}

.properties__add-name {
	flex: 1 1 160px;
	margin: 0;
}

.properties__add-type {
	margin: 0;
}

.properties__add-error {
	flex: 1 1 100%;
	color: var(--color-error-text, var(--color-error));
}

.properties__add-button {
	margin-top: 4px;
}

@media (max-width: 600px) {
	.properties__list {
		grid-template-columns: minmax(0, 1fr) auto;
	}

	.properties__name {
		grid-column: 1 / 3;
		max-width: none;
	}

	.properties__value,
	.properties__row:not(:has(.properties__row-menu)) .properties__value {
		grid-column: 1 / 2;
	}

	.properties__row:not(:has(.properties__row-menu)) .properties__value {
		grid-column: 1 / 3;
	}
}

@media print {
	.properties__menu,
	.properties__row-menu,
	.properties__add-button {
		display: none;
	}
}
</style>
