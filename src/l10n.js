// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { t as translate, n as translatePlural } from '@nextcloud/l10n'

/**
 * The app's texts through Nextcloud's translations (l10n/ of the app).
 */
export const t = (text, vars) => translate('moondot', text, vars)
export const n = (singular, plural, count, vars) => translatePlural('moondot', singular, plural, count, vars)
