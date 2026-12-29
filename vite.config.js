// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

// Builds the frontend into the app folder: js/moondot-main.mjs (an ES module, which
// Nextcloud's Util::addScript loads as one) with its chunks beside it, and
// css/moondot-main.css (Util::addStyle). Mermaid and highlight.js are chunks of their own,
// loaded when a page needs them.
import vue from '@vitejs/plugin-vue'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url)))

export default defineConfig({
	// Relative, so that chunks and their preloads resolve from the module's own URL
	// (apps/ or custom_apps/, wherever the app is installed).
	base: './',
	plugins: [vue()],
	define: {
		appName: JSON.stringify('moondot'),
		appVersion: JSON.stringify(version),
	},
	build: {
		outDir: 'app/moondot',
		emptyOutDir: false,
		sourcemap: true,
		cssCodeSplit: false,
		rolldownOptions: {
			input: { main: 'src/main.js' },
			output: {
				entryFileNames: 'js/moondot-[name].mjs',
				chunkFileNames: 'js/moondot-[name]-[hash].mjs',
				assetFileNames: (asset) => (asset.names?.[0] ?? '').endsWith('.css')
					? 'css/moondot-main.css'
					: 'js/moondot-[name]-[hash][extname]',
			},
		},
	},
	test: {
		environment: 'jsdom',
		include: ['tests/js/**/*.test.js'],
	},
})
