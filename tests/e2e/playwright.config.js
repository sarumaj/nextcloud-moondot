// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

// Run by tests/e2e/run.sh, which starts the Nextcloud these tests use (NC_URL, NC_USER,
// NC_PASSWORD). One worker: the tests share the admin's wiki and its settings.
import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
	testDir: '.',
	testMatch: '*.spec.js',
	workers: 1,
	retries: 0,
	timeout: 60_000,
	reporter: [['list']],
	outputDir: '../../test-results',
	use: {
		baseURL: process.env.NC_URL ?? 'http://nc',
		...devices['Desktop Chrome'],
		viewport: { width: 1280, height: 800 },
		trace: 'retain-on-failure',
	},
})
