// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createApp } from 'vue'
import App from './App.vue'
import { router } from './router.js'

import './styles.css'

createApp(App).use(router).mount('#moondot')
