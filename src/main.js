// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createApp } from 'vue'
import App from './App.vue'
import { router } from './router.js'
import { beforeUnload } from './unsaved.js'

import './styles.css'

window.addEventListener('beforeunload', beforeUnload)
// Files dropped where the app takes none are not opened by the browser in place of the app.
for (const type of ['dragover', 'drop']) {
	window.addEventListener(type, (event) => {
		if ([...(event.dataTransfer?.types ?? [])].includes('Files')) {
			event.preventDefault()
		}
	})
}
createApp(App).use(router).mount('#moondot')
