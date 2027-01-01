// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Every text of the app (t() and n() in src/, $this->l->t() in lib/) has its German and Polish
// translation, with the same placeholders.
const root = join(__dirname, '..', '..')

function files(dir) {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name)
		return statSync(path).isDirectory() ? files(path) : /\.(js|vue|php)$/.test(name) ? [path] : []
	})
}

/** A string literal's text: its escapes undone. */
function literal(text) {
	return text.replace(/\\(.)/g, '$1')
}

function texts() {
	const found = new Set()
	const single = /(?<![\w.])(?:t|\$this->l->t|\$l->t)\(\s*(['"])((?:\\.|(?!\1).)*)\1/g
	const plural = /(?<![\w.])n\(\s*(['"])((?:\\.|(?!\1).)*)\1\s*,\s*(['"])((?:\\.|(?!\3).)*)\3/g
	for (const file of [...files(join(root, 'src')), ...files(join(root, 'app', 'moondot', 'lib'))]) {
		const source = readFileSync(file, 'utf8')
		for (const match of source.matchAll(single)) {
			found.add(literal(match[2]))
		}
		for (const match of source.matchAll(plural)) {
			found.add(`_${literal(match[2])}_::_${literal(match[4])}_`)
		}
	}
	return [...found]
}

const placeholders = (text) => [...String(text).matchAll(/\{\w+\}|%[sd]/g)].map((m) => m[0]).sort()

describe.each(['de', 'de_DE', 'pl'])('%s', (language) => {
	const bundle = JSON.parse(readFileSync(join(root, 'app', 'moondot', 'l10n', `${language}.json`), 'utf8'))
	const script = readFileSync(join(root, 'app', 'moondot', 'l10n', `${language}.js`), 'utf8')

	it('translates every text', () => {
		const all = texts()
		expect(all.length).toBeGreaterThan(100)
		expect(all.filter((text) => !(text in bundle.translations))).toEqual([])
	})

	it('keeps the placeholders', () => {
		for (const [text, translation] of Object.entries(bundle.translations)) {
			for (const form of [translation].flat()) {
				expect(placeholders(form), text).toEqual(placeholders(text.replace(/^_(.*)_::_.*_$/, '$1')))
			}
		}
	})

	it('has the same texts in the .js as in the .json', () => {
		const registered = JSON.parse(script.slice(script.indexOf('{'), script.lastIndexOf('}') + 1))
		expect(registered).toEqual(bundle.translations)
	})
})

// Moondot has its own words (README, Terms): the Moondot folder, not a wiki or its root.
describe('terms', () => {
	const borrowed = /\bwiki\b|\bwikis\b|wiki root|Stammordner|folder główny/i

	it.each(['de', 'de_DE', 'pl'])('%s: no text speaks of a wiki', (language) => {
		const bundle = JSON.parse(readFileSync(join(root, 'app', 'moondot', 'l10n', `${language}.json`), 'utf8')).translations
		const found = Object.entries(bundle).filter(([text, translation]) => borrowed.test(text) || [translation].flat().some((form) => borrowed.test(form)))
		expect(found).toEqual([])
	})

	it('the app\'s texts do not either', () => {
		expect(texts().filter((text) => borrowed.test(text))).toEqual([])
	})
})

// Nextcloud's two German: de addresses the user as du, de_DE (Deutsch (Sie)) as Sie; it picks
// one by the user's language setting.
describe('de_DE', () => {
	const read = (language) => JSON.parse(readFileSync(join(root, 'app', 'moondot', 'l10n', `${language}.json`), 'utf8')).translations
	const informal = /\b(du|dich|dir|dein\w*)\b|\b(Versuche|Wähle|Gib|Richte|Speichere|Schreibe|Bearbeite|Möchtest|hast|darfst)\b/i

	it('says Sie, never du', () => {
		const formal = read('de_DE')
		expect(Object.values(formal).flat().filter((text) => informal.test(text))).toEqual([])
	})

	it('differs from de only where de says du', () => {
		const de = read('de')
		const formal = read('de_DE')
		for (const [text, translation] of Object.entries(formal)) {
			if (JSON.stringify(translation) !== JSON.stringify(de[text])) {
				expect(informal.test([de[text]].flat().join(' ')), text).toBe(true)
			}
		}
	})
})
