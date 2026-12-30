<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import { ref } from 'vue'
import NcActionButton from '@nextcloud/vue/components/NcActionButton'
import NcActions from '@nextcloud/vue/components/NcActions'
import { t } from '../../l10n.js'

/**
 * Markdown Wiki's formatting bar (docs/parity.md, E-2): each button emits `format` with the
 * name of a function of markdown/format.js and its arguments. On a narrow screen the bar
 * scrolls sideways instead of wrapping.
 */
defineProps({
	disabled: { type: Boolean, default: false },
})
const emit = defineEmits(['format'])

const isMac = /Mac|iPhone|iPad/.test(navigator.platform ?? '')
const mod = isMac ? '⌘' : 'Ctrl+'

const buttons = [
	{ label: 'B', title: t('Bold ({shortcut})', { shortcut: `${mod}B` }), op: ['toggleInline', '**'], class: 'format-bar__bold' },
	{ label: 'I', title: t('Italic ({shortcut})', { shortcut: `${mod}I` }), op: ['toggleInline', '*'], class: 'format-bar__italic' },
	{ label: 'S', title: t('Strikethrough'), op: ['toggleInline', '~~'], class: 'format-bar__strike' },
	{ label: 'H1', title: t('Heading 1'), op: ['heading', 1] },
	{ label: 'H2', title: t('Heading 2'), op: ['heading', 2] },
	{ label: 'H3', title: t('Heading 3'), op: ['heading', 3] },
	{ label: t('• List'), title: t('Bullet list'), op: ['bulletList'] },
	{ label: t('1. List'), title: t('Numbered list'), op: ['orderedList'] },
	{ label: t('☑ List'), title: t('Task list'), op: ['taskList'] },
	{ label: t('Quote'), title: t('Quote'), op: ['quote'] },
	{ label: t('Link'), title: t('Link ({shortcut})', { shortcut: `${mod}K` }), op: ['link'] },
	{ label: t('Image'), title: t('Image'), op: ['image'] },
	{ label: '</>', title: t('Inline code'), op: ['toggleInline', '`'] },
]

/** Markdown Wiki's languages of a code block ('' plain text). */
const languages = [
	['', t('Plain text')],
	['bash', 'Bash'],
	['c', 'C'],
	['cpp', 'C++'],
	['csharp', 'C#'],
	['css', 'CSS'],
	['go', 'Go'],
	['html', 'HTML'],
	['java', 'Java'],
	['javascript', 'JavaScript'],
	['json', 'JSON'],
	['markdown', 'Markdown'],
	['php', 'PHP'],
	['python', 'Python'],
	['rust', 'Rust'],
	['sql', 'SQL'],
	['typescript', 'TypeScript'],
	['yaml', 'YAML'],
]
const language = ref('')

const diagrams = [
	['flowchart', t('Flowchart')],
	['sequence', t('Sequence diagram')],
	['class', t('Class diagram')],
	['state', t('State diagram')],
]
</script>

<template>
	<div class="format-bar" role="toolbar" :aria-label="t('Formatting')">
		<button
			v-for="button in buttons"
			:key="button.title"
			type="button"
			class="format-bar__button"
			:class="button.class"
			:title="button.title"
			:aria-label="button.title"
			:disabled="disabled"
			@mousedown.prevent
			@click="emit('format', ...button.op)">
			{{ button.label }}
		</button>
		<span class="format-bar__group">
			<select
				v-model="language"
				class="format-bar__language"
				:aria-label="t('Language of the code block')"
				:disabled="disabled">
				<option v-for="[value, name] in languages" :key="value" :value="value">
					{{ name }}
				</option>
			</select>
			<button
				type="button"
				class="format-bar__button"
				:title="t('Code block')"
				:disabled="disabled"
				@mousedown.prevent
				@click="emit('format', 'codeBlock', language)">
				{{ t('Code') }}
			</button>
		</span>
		<NcActions
			:menuName="t('Diagram')"
			:aria-label="t('Insert a diagram')"
			:disabled="disabled"
			variant="tertiary"
			class="format-bar__menu">
			<NcActionButton
				v-for="[type, name] in diagrams"
				:key="type"
				closeAfterClick
				@click="emit('format', 'diagram', type)">
				{{ name }}
			</NcActionButton>
		</NcActions>
		<button
			type="button"
			class="format-bar__button"
			:title="t('Horizontal rule')"
			:aria-label="t('Horizontal rule')"
			:disabled="disabled"
			@mousedown.prevent
			@click="emit('format', 'rule')">
			―
		</button>
	</div>
</template>

<style scoped>
.format-bar {
	display: flex;
	flex-wrap: nowrap;
	gap: 2px;
	align-items: center;
	padding: 4px 8px;
	overflow-x: auto;
	border-bottom: 1px solid var(--color-border);
	scrollbar-width: thin;
}

.format-bar__button {
	flex: 0 0 auto;
	min-width: 32px;
	min-height: 32px;
	margin: 0;
	padding: 0 8px;
	border: none;
	border-radius: var(--border-radius-element, 8px);
	background: transparent;
	color: var(--color-main-text);
	font-size: var(--default-font-size, 15px);
	cursor: pointer;
}

.format-bar__button:hover:not(:disabled),
.format-bar__button:focus-visible {
	background: var(--color-background-hover);
}

.format-bar__button:disabled {
	opacity: 0.5;
	cursor: default;
}

.format-bar__bold {
	font-weight: bold;
}

.format-bar__italic {
	font-style: italic;
}

.format-bar__strike {
	text-decoration: line-through;
}

.format-bar__group {
	display: inline-flex;
	flex: 0 0 auto;
	gap: 2px;
	align-items: center;
}

.format-bar__language {
	min-height: 32px;
	margin: 0;
}

.format-bar__menu {
	flex: 0 0 auto;
}
</style>
