# Moondot: design

Moondot is a Nextcloud app that turns a folder of the user's Files (the *wiki root*) into a
Markdown wiki. It takes over the behaviour of [Markdown Wiki][upstream] 0.1.2 (`markdown_wiki`,
AGPL-3.0-or-later, by João Sacramento), which is recorded in [docs/parity.md](docs/parity.md),
fixes its bugs, and adds one feature: Obsidian's properties (the YAML frontmatter) shown and
edited as a panel. Nothing else is new: no wikilinks, graph, canvas or plugins.

Moondot is written anew; no code of Markdown Wiki is copied. Its behaviour was studied in a
running Nextcloud and from its source.

[upstream]: https://github.com/JoaoMSacramento/markdown-wiki

## Goals and limits

- **Parity:** every behaviour of `docs/parity.md` marked *keep* works the same or better.
- **The bug:** long file and folder names never push the navigation tree sideways: they are cut
  with an ellipsis and shown whole in a tooltip (parity: B-1).
- **Properties:** the frontmatter of a page is a panel of typed fields, not raw YAML; writing it
  back keeps every byte of what was not changed, and what changed is written as Obsidian writes
  it. Tags and aliases are found by the search.
- **Files stay files:** pages are plain `.md` files; no database tables, no index of our own,
  nothing written beside the user's files.
- **Nextcloud's rules:** every file access goes through Nextcloud's Files API as the signed-in
  user, so permissions, shares, external storages, locks, versions and the trash bin work as
  in Files.
- Supported: Nextcloud 32 to 36, PHP 8.2 and later, current browsers.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI["Vue 3 components<br/>(@nextcloud/vue)"] --> Store["wiki store<br/>(reactive state)"]
    Store --> Api["api.js<br/>(@nextcloud/axios)"]
    UI --> Render["render.js<br/>marked + DOMPurify<br/>highlight.js, Mermaid"]
    UI --> FM["frontmatter.js<br/>parse / write"]
  end
  Api -->|JSON, CSRF token| Ctl["ApiController"]
  Api -->|uploads, downloads, images| Dav["Nextcloud WebDAV"]
  Ctl --> Wiki["WikiService"]
  Ctl --> Search["SearchService"]
  Wiki --> Root["WikiRoot<br/>(path sandbox)"]
  Search --> Root
  Root --> Files["IRootFolder<br/>user folder"]
  Ctl --> Settings["SettingsService<br/>(IUserConfig)"]
```

### Backend (PHP, `app/moondot/lib/`)

The controllers are thin: they read the request, call a service and turn its result or its
exception into JSON. The logic is in services that tests can run without Nextcloud.

| Class                       | Does                                                                         |
| --------------------------- | ---------------------------------------------------------------------------- |
| `Controller\PageController` | The app's page; every `/apps/moondot/…` page URL (deep links) loads it.      |
| `Controller\ApiController`  | The JSON API below; CSRF checked (no `#[NoCSRFRequired]` on API routes).     |
| `Service\SettingsService`   | The user's wiki root, in `IUserConfig` (`moondot`, `wiki_root`).             |
| `Service\WikiRoot`          | Resolves wiki paths to nodes, and nodes back to wiki paths: the sandbox.     |
| `Service\WikiService`       | List, read, save (with a version check), create, rename, move, copy, delete. |
| `Service\SearchService`     | Names, tags, aliases and contents of the pages, with limits.                 |
| `Service\FrontmatterReader` | Reads `tags` and `aliases` (and `tag`, `alias`) from a page for the search.  |
| `Exception\*`               | `NotFound`, `Forbidden`, `Conflict`, `Invalid`: mapped to 404/403/409/400.   |

#### The path sandbox

The API speaks only in **wiki paths**: relative to the wiki root, `/`-separated, no leading
slash (`Notes/Recipes.md`; `""` is the root). Absolute paths of the user's Files never come in
from the browser except when the root itself is chosen.

`WikiRoot::resolve(string $wikiPath): Node`:

1. Rejects NUL and control characters, backslashes, empty segments in the middle, and the
   segments `.` and `..` (no normalising: such a path is refused, not interpreted).
2. Gets the node with `$rootFolder->getUserFolder($uid)->get($rootPath)` and then
   `$root->get($wikiPath)`: the Files API, never a local file system path, so no symlink on a
   disk is followed and the storage wrappers (permissions, shares, encryption) apply.
3. Checks the result is inside the root again by its node path:
   `str_starts_with($node->getPath(), $root->getPath() . '/')` or the root itself. This guards
   against a mount point that is not where its path suggests.

A node is turned back with `$root->getRelativePath($node->getPath())`; a node outside the root
(e.g. a search hit through a moved mount) has none and is dropped. Writes check the node's
permissions (`isUpdateable`, `isCreatable`, `isDeletable`) first so that a read-only share gives
a 403 with a message instead of an exception from the storage. Errors of the Files API
(`NotFoundException`, `NotPermittedException`, `LockedException`, `InvalidPathException`) are
caught and mapped; nothing gives a 500.

Shares and external storages inside the root appear as folders, as in Files. A share the user
may only read shows its pages without the edit actions.

#### API

All under `/apps/moondot/api/v1`, JSON, the CSRF token in the `requesttoken` header (as
`@nextcloud/axios` sends it).

| Method and path       | Does                                                                  |
| --------------------- | --------------------------------------------------------------------- |
| `GET settings`        | `{root, rootName}` (`root` is the absolute path in Files, or `""`).   |
| `PUT settings`        | `{root}`: sets the wiki root (a folder, not `/`); returns as GET.     |
| `GET tree?path=&all=` | One folder's entries, folders first; `.md` only unless `all=1`.       |
| `GET pages`           | Every page of the wiki in tree order (previous/next, links).          |
| `GET page?path=`      | `{path, name, content, etag, mtime, permissions}` of a `.md` file.    |
| `PUT page`            | `{path, content, etag}`: saves if `etag` is the file's; else 409.     |
| `POST page`           | `{path}`: creates an empty page (409 if the name is taken).           |
| `POST folder`         | `{path}`: creates a folder.                                           |
| `POST move`           | `{from, to}`: rename and move, never over an existing name.           |
| `POST copy`           | `{from}`: duplicates as `Name (copy).md`, `Name (copy 2).md`, …       |
| `DELETE node?path=`   | Deletes into the trash bin (as Files does).                           |
| `GET search?q=`       | Results `{path, name, match: name/tag/alias/content, snippet, tags}`. |

An entry of `tree` is `{name, path, type: folder/file, kind, mime, size, mtime, permissions}`,
where `kind` is the icon's family (markdown, image, pdf, text, code, archive, file). The wiki
root is never one of the paths a write may change or remove.

Uploads, downloads and the images inside pages use Nextcloud's WebDAV directly, with URLs made
by `@nextcloud/router`'s `generateRemoteUrl('dav/files/<user>/…')`: they need no app code,
stream large files, and work without pretty URLs (Markdown Wiki's DAV URLs did not, parity:
B-6). Uploads send `If-None-Match: *`, so nothing is overwritten. A folder is downloaded as a
ZIP by Nextcloud's `?accept=zip`.

#### Saving and conflicts

`GET page` returns the file's etag; `PUT page` sends it back. When the file changed in between
(the Text app, a sync client, another tab), the save answers 409 with the current etag, and the
editor offers *Overwrite* or *Reload* (keeping the user's text to copy). Saving writes with
`File::putContent`, so Nextcloud keeps a version, and takes the file's lock.

#### Search

`SearchService` finds the wiki's pages with one file cache query
(`$root->searchByMime('text/markdown')`, which also finds `.markdown`) instead of walking every
folder, then:

1. matches the query against the name, then the `tags` and `aliases` (`#tag` searches the tags
   only), from `FrontmatterReader`, then the contents;
2. reads a page's content only while the result list is not full, and only up to 1 MiB of it;
3. caches what it read per file id and etag in Nextcloud's local memory cache (`ICacheFactory`),
   so typing does not read every page again;
4. stops at 100 results or 2 seconds, and says so in the answer (`truncated`).

The snippet is plain text (frontmatter and Markdown markup are not stripped, as in Markdown
Wiki) with the match's offsets, so that the browser can highlight it without HTML from the
server.

`FrontmatterReader` reads only what the search needs: the block between the first two `---`
lines, the keys `tags`, `tag`, `aliases`, `alias`, as a block list, a flow list or a string
(split at commas, and tags also at spaces; a leading `#` dropped). It is not a YAML parser and
never writes.

### Frontend (`src/`)

Vue 3 with the components of `@nextcloud/vue` 9 (the layout, buttons, dialogs, action menus,
inputs), built by Vite into `app/moondot/js/` as ES modules; Mermaid and highlight.js are loaded
when a page needs them, in chunks of their own.

| Part                        | Does                                                              |
| --------------------------- | ----------------------------------------------------------------- |
| `main.js`, `App.vue`        | `NcContent` with `NcAppNavigation` (the tree) and `NcAppContent`. |
| `router.js`                 | `/apps/moondot/p/<wiki path>#heading`: deep links, back button.   |
| `store/wiki.js`             | Root, tree state, open page, edit state; no Vuex/Pinia needed.    |
| `api.js`                    | The calls above; one place for URLs and error messages.           |
| `components/Navigation/*`   | Search box, root block, view switch, tree (`TreeItem.vue`).       |
| `components/Page/*`         | Toolbar and breadcrumbs, view, table of contents, prev/next.      |
| `components/Editor/*`       | Text area, formatting bar, split preview.                         |
| `components/Properties/*`   | The properties panel and one field component per type.            |
| `components/Dialogs/*`      | Create, rename, move, delete, unsaved changes, properties.        |
| `components/FolderView.vue` | A folder's entries in the main area.                              |
| `markdown/render.js`        | marked, the heading ids, image and link rewriting, DOMPurify.     |
| `markdown/toc.js`           | The table of contents from the same heading ids as the render.    |
| `markdown/format.js`        | The formatting bar's text operations (pure functions).            |
| `frontmatter/*.js`          | Split, parse, type and write the properties.                      |

The pure modules (`markdown/*`, `frontmatter/*`, the path helpers) hold the logic and have no
Vue or DOM dependency beyond DOMPurify's, so that Vitest covers them fully.

#### The navigation tree and long names

`TreeItem.vue` is one row: a chevron, an icon, the name, an action menu. The row is a flex box
of the pane's width; the name has `flex: 1 1 auto; min-width: 0; overflow: hidden;
text-overflow: ellipsis; white-space: nowrap` and the whole name as its `title`; the tree has
`overflow-x: hidden`, and nothing ever scrolls it sideways. Indentation is a CSS variable per
level and is capped (after 8 levels it no longer grows), so deep trees do not squeeze the names
to nothing. The pane is `NcAppNavigation`'s: on a phone it is a drawer with the menu button.

Folders load when opened; the open folders are kept in `localStorage` per wiki root, so a
reload or a deep link opens the tree where it was. The right-click menu and the row's `⋯` menu
are the same `NcActions` list.

#### Rendering

- marked with GFM (tables, task lists, strikethrough, autolinks), `breaks` off, as Markdown
  Wiki.
- Heading ids: one slug function and one counter for the renderer and the table of contents
  (Markdown Wiki's could disagree, parity: B-15). The contents list h1 to h3.
- Images: relative paths resolve from the page's folder, `/…` from the wiki root, and become
  WebDAV URLs; paths that leave the root stay as they are and do not load.
- Links: a relative link to a page opens it in the app (with its `#heading`); a relative link to
  another file opens its download; external links open in a new tab with `rel=noopener`.
- DOMPurify with its HTML profile, without `style`, `form`, `input` (but the task lists'
  disabled check boxes), `iframe`, `id`/`name` outside the headings (no clobbering of the app's
  DOM).
- Mermaid with `securityLevel: 'strict'`, re-rendered only when a diagram's source changed (not
  on every keystroke) and when the theme switches between light and dark.

#### The editor

A text area as in Markdown Wiki (no WYSIWYG): modes Markdown, Split (the default) and Preview,
the same formatting bar and shortcuts (Ctrl+S, Ctrl+B, Ctrl+I, Ctrl+K), the unsaved changes
dialog on every way out, including the router's navigation and closing the tab.

### Properties (Obsidian's frontmatter)

A page *has properties* when its first line is `---` and a later line is `---` (or `...`), as in
Obsidian. `frontmatter/split.js` cuts the file into three byte-exact strings: the opening and
closing fences with their line ends, the YAML between them, and the body.

**Reading:** the YAML is parsed with the `yaml` library (YAML 1.2, core schema). Each top-level
key becomes a property; its type is, in this order:

1. `tags`, `aliases`, `cssclasses` (and the old `tag`, `alias`, `cssclass`): lists;
2. the type Obsidian recorded in the vault, when the wiki root (or a folder above the page, up
   to the root) has `.obsidian/types.json` (`text`, `multitext`, `number`, `checkbox`, `date`,
   `datetime`, `tags`, `aliases`);
3. else the value's shape: a sequence a list, a boolean a checkbox, a number a number,
   `YYYY-MM-DD` a date, `YYYY-MM-DDTHH:mm[:ss]` a date and time, everything else text; an empty
   value is text.

What Obsidian cannot show either (nested maps, lists of maps, anchors, a value that does not
match its recorded type) is shown as a read-only row with its YAML, and kept as it is. YAML that
does not parse is shown as a warning, and the page opens with its frontmatter in the editor's
text, so nothing is lost.

**The panel:** above the page, collapsible like Obsidian's. In the view it shows the values
(tags as chips that start a `#tag` search, dates in the user's locale, check boxes read-only).
In the editor each property is a field for its type (text, a list of chips, number, check box,
date, date and time), with a menu to remove it, and *Add property* (a name and a type). The
editor's text area holds the body alone; the frontmatter is written back on save.

**Writing:** `frontmatter/write.js` changes only what changed. The YAML is cut into one block per
top-level key (its line and the indented lines and comments that follow). On save:

- unchanged properties keep their bytes exactly (quoting, comments, order, flow or block style);
- a changed property's block is replaced by its new form, in place;
- a removed property's block is removed;
- a new property is appended after the last one;
- when nothing changed, the file is not touched (and *Save* stays disabled).

A changed or new value is written as Obsidian writes it: `key: value`; lists as block
sequences indented by two spaces (`- item` under the key), an empty list as `key: []`; numbers
and booleans plain; dates as `2027-04-01`, dates and times as the input gives them
(`2027-04-01T10:30`); strings plain when that reads back as the same string, else in double
quotes (`"[[Link]]"`, `"12"`, `"yes: no"`); an empty value as `key:` with nothing after.
Line ends follow the file's (LF or CRLF).

The tests check this against a corpus of frontmatter as Obsidian writes it (tests/js/fixtures):
parse, change nothing, write: the same bytes; change one value: only that block differs.

## Localisation

Every text goes through `t('moondot', …)` and `n()` (`@nextcloud/l10n`), dates through the
user's locale. The app ships in English first; translations come in `l10n/`.

## Tests

| Level  | Tool                                    | Covers                                                                          |
| ------ | --------------------------------------- | ------------------------------------------------------------------------------- |
| PHP    | PHPUnit, `nextcloud/ocp` interfaces     | The sandbox (every rejected path), services, controllers' status codes, search. |
| JS     | Vitest (jsdom)                          | Frontmatter round trips, rendering, slugs, the toc, formatting, components.     |
| Static | Psalm, php-cs-fixer, ESLint, Stylelint  | Nextcloud's coding standards.                                                   |
| Server | dawid/ci-actions `nextcloud-app-server` | Install, enable, routes and `tests/server/check.sh` on Nextcloud 32 and 35.     |
| E2E    | Playwright                              | The browser against a real Nextcloud in Docker (below).                         |

The PHP tests use fakes of the Files API that behave as Nextcloud's do: the same exceptions,
`getRelativePath()` returning null outside, `get()` refusing `..`; those answers were recorded
against a real Nextcloud (tests/e2e covers the same cases through HTTP).

The end-to-end tests start the official `nextcloud` image with the built app mounted, seed a
wiki (tests/e2e/fixtures: nested folders, long names, frontmatter of every type, code, Mermaid,
images, links), and run Playwright in Microsoft's Playwright image on the same Docker network.
Each slice of the work adds its cases, with screenshots before (Markdown Wiki) and after.

## Building and releasing

- `npm ci && npm run build` writes `app/moondot/js/`; the folder is not committed.
- CI (`.forgejo/workflows/ci.yml`): PHP lint, PHPUnit per Nextcloud version, the coding
  standards and Psalm, ESLint/Stylelint, Vitest, the build, markdownlint, the server check and
  the end-to-end tests.
- Releases as in the owner's other apps: the release bot (or the owner) tags `vX.Y.Z` from the
  Conventional Commits and `CHANGELOG.md`; `.forgejo/workflows/release.yml` builds the frontend,
  packs `app/moondot` with the built `js/` and the licence, and hands that archive to
  `dawid/ci-actions`' `nextcloud-app-release` (signed and on the app store once the store's key
  and token are set).

## Differences from Markdown Wiki

Kept on purpose: the text area editor and its bar, the views Markdown and All files, the toc of
h1 to h3, the search over names and contents, the dialogs and their texts.

Changed, as fixes: the tree's long names (B-1), CSRF on every write (S-1), the sandbox and its
clean errors (S-2), sanitising (S-3), the search's cost (S-4), the DAV URLs (B-6), conflicts on
save (B-10), the delete dialog naming the trash bin (B-11), one sort order (B-17), a phone
layout (M-1), deep links and the back button (R-1). New: the properties panel, and tags and
aliases in the search.
