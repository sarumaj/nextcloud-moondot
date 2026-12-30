// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Text as HTML. @param {string} s */
export function escapeHtml(s) {
	return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/** Text as an HTML attribute value in double quotes. @param {string} s */
export function escapeAttribute(s) {
	return escapeHtml(s).replace(/"/g, '&quot;')
}
