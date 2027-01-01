# Moondot

Your Markdown pages in Nextcloud: Moondot shows one folder of your files as pages, with a navigation
tree, pages rendered with tables, task lists, highlighted code and Mermaid diagrams, an editor with
a live preview, full-text search, and the properties (frontmatter) that Obsidian writes, shown and
edited as a panel. The pages stay ordinary `.md` files in Nextcloud Files. You can sync them, edit
them in Obsidian or any other editor, and share them like any other file.

![A page with its properties, the tree and the contents](https://git.ciepiela.org/dawid/nextcloud-moondot/media/branch/main/screenshots/page.png)

## Features

- **Navigation:** the folder tree (Markdown files only, or all files), breadcrumbs, previous
  and next page, a table of contents, and a link for every page and heading. The browser's back
  button works. Long names are cut short, so they never push the navigation sideways.
- **Pages:** GitHub Flavored Markdown with tables, task lists, footnotes, highlighted code, Mermaid
  diagrams, math (`$…$`, `$$…$$`), Obsidian's callouts (also foldable), images from the Moondot
  folder and links between pages, also Obsidian's wikilinks (`[[Page]]`, `![[image.png]]`), in
  Nextcloud's light or dark theme. A wikilink to a page not written yet creates it. Renaming a page
  does not change the links to it. Tasks are ticked right in the page. Under each page: its words
  and reading time, and "Linked from", the pages that link to it.
- **Editor:** CodeMirror with full Markdown highlighting and five layouts: editor, preview, side
  by side, or the editor above or below the preview. Your layout is remembered, and on a phone
  one pane shows at a time. It has a formatting bar and link completion for pages and headings,
  also after `[[`.
  Files you paste or drop are uploaded into an `attachments` folder beside the page. A page
  changed elsewhere since you opened it is never overwritten unasked.
- **Properties:** Obsidian's frontmatter (tags, aliases, CSS classes, text, lists, numbers,
  check boxes, dates and times) in a panel above the page. The types come from the vault's
  `.obsidian/types.json` when there is one. Each type is edited as a field, and Edit as YAML is
  there for the rest. Only what you changed is written back: the other lines keep their bytes,
  comments and order.
- **Favourites and recent pages** above the tree. The favourites are Nextcloud's own, so a
  star in Moondot is a star in Files. The recent pages are the last ten you opened, on any
  device.
- **Search** in names, tags (`#tag`), aliases and contents, with the match highlighted and your
  recent searches.
  Nextcloud's search in the header (Ctrl+K) finds the pages too.
- **Files:** create, upload (files and folders), rename, move (also by drag and drop),
  duplicate, download and delete into the trash bin. Every action follows your permissions in
  Nextcloud.
- **Keyboard:** `/` searches, `e` edits the page, and Escape leaves the editor. CodeMirror's own
  keys and Ctrl+S, Ctrl+B, Ctrl+I and Ctrl+K work while you edit.
- **Print:** the browser prints the page alone, or saves it as a PDF.
- English, German and Polish.

| The editor, side by side, in the dark theme                                                          | Properties in the editor                                                                                     |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| ![Editor](https://git.ciepiela.org/dawid/nextcloud-moondot/media/branch/main/screenshots/editor.png) | ![Properties](https://git.ciepiela.org/dawid/nextcloud-moondot/media/branch/main/screenshots/properties.png) |

| Search by tag                                                                                        | On a phone                                                                                         |
| ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| ![Search](https://git.ciepiela.org/dawid/nextcloud-moondot/media/branch/main/screenshots/search.png) | ![Phone](https://git.ciepiela.org/dawid/nextcloud-moondot/media/branch/main/screenshots/phone.png) |

## Installing

Moondot needs Nextcloud 32 to 36 and PHP 8.2 or later. Download `moondot-X.Y.Z.tar.gz` from the
[releases](https://git.ciepiela.org/dawid/nextcloud-moondot/releases), unpack it into your
server's `custom_apps` folder (or `apps`), and enable it:

```bash
tar -xzf moondot-X.Y.Z.tar.gz -C /var/www/html/custom_apps
sudo -u www-data php occ app:enable moondot
```

Open Moondot from the app menu and choose the folder of your files that Moondot shows, the
*Moondot folder*. Each user chooses their own, and nothing else needs setting up. The button
beside the folder's name at the top of the navigation changes it later.

## Using it with Obsidian

Point Moondot at the folder of an Obsidian vault and both work on the same files. Moondot reads
the vault's recorded property types and writes properties the way Obsidian writes them. It
keeps any frontmatter it cannot show as fields (nested values, anchors) exactly as it is.
Moondot does not use Obsidian's other settings or plugins.

## Terms

The words Moondot uses in its interface and documentation:

| Term           | Meaning                                                                                        |
| -------------- | ---------------------------------------------------------------------------------------------- |
| Moondot folder | The one folder of your Nextcloud Files that Moondot shows; each user chooses their own.        |
| Page           | A Markdown file (`.md`) in the Moondot folder: shown rendered, edited in the editor.           |
| Tree           | The folders and pages of the Moondot folder in the navigation.                                 |
| Properties     | A page's frontmatter: the YAML block at its top that Obsidian writes.                          |
| Wikilink       | Obsidian's link between pages, `[[Page]]`, and its embed, `![[image.png]]`.                    |
| Path           | Where a page or file is inside the Moondot folder (`Notes/Recipes.md`), as links and URLs use. |

## Development

How to build, test and check the app is in [docs/developer.md](docs/developer.md), the design
in [DESIGN.md](DESIGN.md), and the behaviour it keeps from the Markdown Wiki app in
[docs/parity.md](docs/parity.md). Changes are listed in [CHANGELOG.md](CHANGELOG.md), and
security reports go as [SECURITY.md](SECURITY.md) says. Releases are tagged from the
Conventional Commits (`.cz.toml`) and built by `.forgejo/workflows/release.yml`.

## Licence

Copyright 2026 Dawid Ciepiela. [AGPL-3.0-or-later](LICENSE).
