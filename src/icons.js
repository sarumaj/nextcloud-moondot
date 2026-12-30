// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

import { mdiFileCodeOutline, mdiFileDocumentOutline, mdiFileImageOutline, mdiFileOutline, mdiFilePdfBox, mdiFolderOutline, mdiFolderZipOutline, mdiLanguageMarkdownOutline } from '@mdi/js'

/** The icon of an entry's kind (the API's `kind`, as Markdown Wiki's icons). */
export const kindIcons = {
	folder: mdiFolderOutline,
	markdown: mdiLanguageMarkdownOutline,
	image: mdiFileImageOutline,
	pdf: mdiFilePdfBox,
	text: mdiFileDocumentOutline,
	code: mdiFileCodeOutline,
	archive: mdiFolderZipOutline,
	file: mdiFileOutline,
}
