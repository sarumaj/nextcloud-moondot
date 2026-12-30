// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { mdiCalendarClockOutline, mdiCalendarOutline, mdiCheckboxMarkedOutline, mdiCodeBraces, mdiFormatListBulleted, mdiLinkVariant, mdiNumeric, mdiTagOutline, mdiText } from '@mdi/js'
import { t } from '../../l10n.js'

/** Each property type's name and icon (Obsidian's type names, the user's words). */
export const typeNames = {
	text: [t('Text'), mdiText],
	multitext: [t('List'), mdiFormatListBulleted],
	number: [t('Number'), mdiNumeric],
	checkbox: [t('Checkbox'), mdiCheckboxMarkedOutline],
	date: [t('Date'), mdiCalendarOutline],
	datetime: [t('Date and time'), mdiCalendarClockOutline],
	tags: [t('Tags'), mdiTagOutline],
	aliases: [t('Aliases'), mdiLinkVariant],
	yaml: [t('YAML'), mdiCodeBraces],
}
