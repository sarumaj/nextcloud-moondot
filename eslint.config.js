// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { recommendedJavascript } from '@nextcloud/eslint-config'

export default [
	...recommendedJavascript,
	{ ignores: ['app/moondot/js/**', 'vendor/**', 'node_modules/**', 'test-results/**'] },
	{
		// Functions are documented where the name and the types do not say enough; a JSDoc block
		// for every helper and a sentence for every obvious parameter would only repeat them.
		rules: {
			'jsdoc/require-jsdoc': 'off',
			'jsdoc/require-param': 'off',
			'jsdoc/require-param-description': 'off',
			'jsdoc/require-returns': 'off',
		},
	},
]
