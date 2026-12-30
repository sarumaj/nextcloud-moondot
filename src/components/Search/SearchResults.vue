<!--
  - SPDX-FileCopyrightText: 2026 Dawid Ciepiela
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup>
import { mdiClose } from '@mdi/js'
import { nextTick } from 'vue'
import { isNavigationFailure, useRouter } from 'vue-router'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcIconSvgWrapper from '@nextcloud/vue/components/NcIconSvgWrapper'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import { kindIcons } from '../../icons.js'
import { n, t } from '../../l10n.js'
import { routeTo } from '../../router.js'
import { clearSearch, folderOf, forget, forgetAll, markParts, remember, resultsCurrent, search, setQuery, tagMatches } from '../../search.js'

/**
 * In place of the tree while a search is typed: its results (name, folder, the content's
 * snippet or the tag or alias that matched, the match marked); while the box has the focus
 * and is empty, the recent searches.
 */
defineProps({
	recentShown: { type: Boolean, default: false },
})
const emit = defineEmits(['leave'])
const router = useRouter()

/** @param {FocusEvent} event */
function focusOut(event) {
	if (!event.relatedTarget?.closest?.('.search-box, .search-results')) {
		emit('leave')
	}
}

const matchLabels = {
	name: () => t('Name'),
	tag: () => t('Tag'),
	alias: () => t('Alias'),
	content: () => t('Content'),
}

/**
 * Opens a result: its query is remembered and the search cleared (parity S-8, S-9).
 *
 * @param {MouseEvent} event
 * @param {{path: string}} result
 */
async function open(event, result) {
	if (event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) {
		return
	}
	event.preventDefault()
	// Results of an earlier query, still shown while the new one is asked: not opened.
	if (!resultsCurrent()) {
		return
	}
	const query = search.resultsOf
	// The editor may ask about unsaved changes: only a page really opened counts.
	const failure = await router.push(routeTo(result.path))
	if (!isNavigationFailure(failure)) {
		remember(query)
		clearSearch()
	}
}

const focusBox = () => nextTick(() => document.querySelector('.search-box input')?.focus())

/** @param {string} query */
function pick(query) {
	setQuery(query, true)
	focusBox()
}

/**
 * Removes a recent search; the focus goes to the next one (or the box).
 *
 * @param {string} query
 */
function drop(query) {
	const index = search.recent.indexOf(query)
	forget(query)
	nextTick(() => {
		const items = document.querySelectorAll('.recent-searches__query')
		const next = items[Math.min(index, items.length - 1)] ?? document.querySelector('.search-box input')
		next?.focus()
	})
}

function dropAll() {
	forgetAll()
	focusBox()
}

/**
 * Arrow keys between the results (and back to the box from the first); Escape clears the search.
 *
 * @param {KeyboardEvent} event
 */
function keydown(event) {
	if (event.key === 'Escape') {
		event.stopPropagation()
		clearSearch()
		focusBox()
		return
	}
	if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
		return
	}
	const items = [...document.querySelectorAll('.search-results__link, .recent-searches__query')]
	const index = items.indexOf(document.activeElement)
	event.preventDefault()
	if (event.key === 'ArrowUp' && index <= 0) {
		document.querySelector('.search-box input')?.focus()
		return
	}
	items[Math.max(0, Math.min(items.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)))]?.focus()
}
</script>

<template>
	<div class="search-results" @keydown="keydown" @focusout="focusOut">
		<template v-if="search.query.trim() !== ''">
			<p v-if="search.loading && search.results.length === 0" class="search-results__note">
				<NcLoadingIcon :size="16" /> {{ t('Searching…') }}
			</p>
			<p v-else-if="search.error" class="search-results__note search-results__note--error">
				{{ search.error }}
			</p>
			<p v-else-if="search.results.length === 0" class="search-results__note">
				{{ search.truncated ? t('The search stopped early. Type more to narrow it down.') : t('No results found.') }}
			</p>
			<template v-else>
				<p class="search-results__count" role="status">
					{{ n('{count} result', '{count} results', search.results.length, { count: search.results.length }) }}
					<NcLoadingIcon v-if="search.loading" :size="16" class="search-results__busy" />
				</p>
				<ul class="search-results__list" :class="{ 'search-results__list--stale': !resultsCurrent() }" :aria-busy="!resultsCurrent()">
					<li v-for="result in search.results" :key="result.path">
						<a
							class="search-results__link"
							:href="router.resolve(routeTo(result.path)).href"
							:title="result.path"
							:aria-disabled="!resultsCurrent() || undefined"
							@click="open($event, result)">
							<span class="search-results__head">
								<NcIconSvgWrapper :path="kindIcons.markdown" :size="18" class="search-results__icon" />
								<span class="search-results__name">
									<template v-for="(part, i) in markParts(result.name, result.match === 'name' ? search.resultsOf : '')" :key="i">
										<mark v-if="part.mark">{{ part.text }}</mark>
										<template v-else>{{ part.text }}</template>
									</template>
								</span>
								<span class="search-results__kind">{{ matchLabels[result.match]?.() ?? '' }}</span>
							</span>
							<span class="search-results__folder">{{ folderOf(result.path) }}</span>
							<span v-if="result.snippet" class="search-results__snippet">{{ result.snippet.before }}<mark>{{ result.snippet.match }}</mark>{{ result.snippet.after }}</span>
							<span v-if="result.tags?.length" class="search-results__tags">
								<span
									v-for="tag in result.tags"
									:key="tag"
									class="search-results__tag"
									:class="{ 'search-results__tag--match': result.match === 'tag' && tagMatches(tag, search.resultsOf) }">#{{ tag }}</span>
							</span>
						</a>
					</li>
				</ul>
				<p v-if="search.truncated" class="search-results__note">
					{{ t('The search stopped early. Type more to narrow it down.') }}
				</p>
			</template>
		</template>
		<section v-else-if="recentShown" class="recent-searches" :aria-label="t('Recent searches')">
			<header class="recent-searches__header">
				<h3>{{ t('Recent searches') }}</h3>
				<NcButton
					v-if="search.recent.length"
					variant="tertiary"
					size="small"
					@mousedown.prevent
					@click="dropAll">
					{{ t('Clear all') }}
				</NcButton>
			</header>
			<p v-if="search.recent.length === 0" class="search-results__note">
				{{ t('No recent searches.') }}
			</p>
			<ul v-else class="recent-searches__list">
				<li v-for="query in search.recent" :key="query" class="recent-searches__item">
					<button
						type="button"
						class="recent-searches__query"
						@mousedown.prevent
						@click="pick(query)">
						{{ query }}
					</button>
					<NcButton
						variant="tertiary"
						size="small"
						:aria-label="t('Remove {query}', { query })"
						@mousedown.prevent
						@click="drop(query)">
						<template #icon>
							<NcIconSvgWrapper :path="mdiClose" :size="16" />
						</template>
					</NcButton>
				</li>
			</ul>
		</section>
	</div>
</template>

<style scoped>
.search-results {
	min-width: 0;
	padding: 0 4px 12px;
	overflow-x: hidden;
}

.search-results__note,
.search-results__count {
	display: flex;
	gap: 6px;
	align-items: center;
	padding: 8px 12px;
	color: var(--color-text-maxcontrast);
}

.search-results__note--error {
	color: var(--color-error-text, var(--color-error));
}

.search-results__busy {
	margin-inline-start: auto;
}

.search-results__list,
.recent-searches__list {
	margin: 0;
	padding: 0;
}

.search-results__list li,
.recent-searches__list li {
	list-style: none;
}

.search-results__list--stale {
	opacity: .6;
}

.search-results__link {
	display: flex;
	flex-direction: column;
	gap: 2px;
	min-width: 0;
	padding: 6px 8px;
	border-radius: var(--border-radius-element, 8px);
	color: var(--color-main-text);
}

.search-results__link:hover,
.search-results__link:focus-visible {
	background: var(--color-background-hover);
}

.search-results__head {
	display: flex;
	gap: 6px;
	align-items: center;
	min-width: 0;
}

.search-results__head :deep(.icon-vue) {
	display: flex;
	flex: 0 0 auto;
	align-items: center;
}

/* Long names are cut, as in the tree. */
.search-results__name,
.search-results__folder {
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.search-results__name {
	flex: 1 1 auto;
	font-weight: 600;
}

.search-results__kind,
.search-results__folder {
	color: var(--color-text-maxcontrast);
	font-size: var(--font-size-small, 13px);
}

.search-results__kind {
	flex: 0 0 auto;
}

.search-results__snippet {
	display: -webkit-box;
	overflow: hidden;
	color: var(--color-text-maxcontrast);
	font-size: var(--font-size-small, 13px);
	overflow-wrap: anywhere;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 3;
}

.search-results mark {
	padding: 0 1px;
	border-radius: 2px;
	background: var(--moondot-match, color-mix(in srgb, var(--color-warning) 30%, transparent));
	color: var(--color-main-text);
}

.search-results__tags {
	display: flex;
	flex-wrap: wrap;
	gap: 4px;
}

.search-results__tag {
	padding: 0 6px;
	border-radius: var(--border-radius-pill, 12px);
	background: var(--color-background-dark);
	font-size: var(--font-size-small, 13px);
}

.search-results__tag--match {
	background: var(--color-primary-element-light);
	color: var(--color-primary-element-light-text);
}

.recent-searches__header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 4px 8px 4px 12px;
}

.recent-searches__header h3 {
	margin: 0;
	font-size: var(--font-size-small, 13px);
	font-weight: bold;
	color: var(--color-text-maxcontrast);
}

.recent-searches__item {
	display: flex;
	align-items: center;
}

.recent-searches__query {
	flex: 1 1 auto;
	min-width: 0;
	min-height: 32px;
	margin: 0;
	padding: 0 12px;
	overflow: hidden;
	border: none;
	border-radius: var(--border-radius-element, 8px);
	background: transparent;
	color: var(--color-main-text);
	text-align: start;
	text-overflow: ellipsis;
	white-space: nowrap;
	cursor: pointer;
}

.recent-searches__query:hover,
.recent-searches__query:focus-visible {
	background: var(--color-background-hover);
}
</style>
