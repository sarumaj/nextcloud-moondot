// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest'
import { retryLocked } from '../../src/files/retry.js'

const locked = Object.assign(new Error('locked'), { status: 423 })

describe('retryLocked', () => {
	it('tries a locked write again, waiting longer each time', async () => {
		const slept = []
		let calls = 0
		const result = await retryLocked(async () => {
			if (++calls < 3) {
				throw locked
			}
			return 'done'
		}, [1, 2, 3], async (ms) => slept.push(ms))
		expect(result).toBe('done')
		expect(slept).toEqual([1, 2])
	})

	it('gives up after the last wait, and at once on another failure', async () => {
		let calls = 0
		await expect(retryLocked(async () => {
			calls++
			throw locked
		}, [1, 2], async () => {})).rejects.toBe(locked)
		expect(calls).toBe(3)

		const other = Object.assign(new Error('gone'), { status: 404 })
		calls = 0
		await expect(retryLocked(async () => {
			calls++
			throw other
		}, [1, 2], async () => {})).rejects.toBe(other)
		expect(calls).toBe(1)
	})
})
