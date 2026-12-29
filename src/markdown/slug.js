// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Heading ids: lower case, accents dropped, letters, digits and dashes kept; the second
 * "Notes" is "notes-2". One slugger per render, used for the headings and the table of
 * contents alike, so their ids always agree.
 */
export function createSlugger() {
	const seen = new Map()
	return (text) => {
		let base = text
			.normalize('NFKD')
			.replace(/\p{M}+/gu, '')
			.toLowerCase()
			.replace(/<[^>]*>/g, '')
			.replace(/&[a-z0-9#]+;/gi, '')
			.replace(/[^\p{L}\p{N}\s-]/gu, '')
			.trim()
			.replace(/\s+/g, '-')
			.replace(/-+/g, '-')
		if (base === '') {
			base = 'section'
		}
		const count = seen.get(base) ?? 0
		seen.set(base, count + 1)
		return count === 0 ? base : `${base}-${count + 1}`
	}
}
