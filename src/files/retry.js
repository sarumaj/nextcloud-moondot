// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

/** How long to wait before each new try, in milliseconds. */
export const LOCKED_WAITS = [250, 750, 1500]

/**
 * Runs a write that Nextcloud may refuse as locked (423) and tries it again a few times. A file
 * is locked while it is read, as when the page view loads the page the editor just left before
 * it is renamed, moved or deleted. Any other failure is thrown at once.
 *
 * @template T
 * @param {() => Promise<T>} action
 * @param {number[]} [waits]
 * @param {(ms: number) => Promise<void>} [sleep]
 * @return {Promise<T>}
 */
export async function retryLocked(action, waits = LOCKED_WAITS, sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))) {
	for (let i = 0; ; i++) {
		try {
			return await action()
		} catch (error) {
			if (error?.status !== 423 || i >= waits.length) {
				throw error
			}
			await sleep(waits[i])
		}
	}
}
