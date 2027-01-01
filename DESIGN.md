# Moondot: design

Moondot is a Nextcloud app that shows a folder of the user's Files (the *Moondot folder*) as
Markdown pages. Its words are the README's [Terms](README.md#terms); the code and the API keep the
shorter `root` for the Moondot folder and call paths inside it *wiki paths*. It takes over the
behaviour of [Markdown Wiki][upstream] 0.1.2 (`markdown_wiki`, AGPL-3.0-or-later, by João
Sacramento), which is recorded in [docs/parity.md](docs/parity.md), fixes its bugs, and adds what
such a wiki misses: an editor with full Markdown syntax highlighting and a choice of layouts,
Obsidian's properties (the YAML frontmatter) shown and edited as a panel, and the features ranked in
[Beyond parity](#beyond-parity). Of Obsidian's syntax beyond the properties it reads wikilinks
(decided by the owner on 2026-12-30, see [Wikilinks](#wikilinks)); no graph, canvas or plugins.

Moondot is written anew; no code of Markdown Wiki is copied. Its behaviour was studied in a
running Nextcloud and from its source.

[upstream]: https://github.com/JoaoMSacramento/markdown-wiki

## Goals and limits

- **Parity:** every behaviour of `docs/parity.md` marked *keep* works the same or better.
- **The bug:** long file and folder names never push the navigation tree sideways: they are cut
  with an ellipsis and shown whole in a tooltip (parity: B-1).
- **The editor:** CodeMirror 6 with full Markdown highlighting, and the layouts editor only,
  preview only, side by side, editor above preview and preview above editor, remembered per
  user; it never changes the layout by itself.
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
| `Service\SettingsService`   | The Moondot folder and the editor layout, in `IUserConfig` (`moondot`).      |
| `Service\WikiRoot`          | Resolves wiki paths to nodes, and nodes back to wiki paths: the sandbox.     |
| `Service\WikiService`       | List, read, save (with a version check), create, rename, move, copy, delete. |
| `Service\SearchService`     | Names, tags, aliases and contents of the pages, with limits.                 |
| `Service\FrontmatterReader` | Reads `tags` and `aliases` (and `tag`, `alias`) from a page for the search.  |
| `Exception\*`               | `NotFound`, `Forbidden`, `Conflict`, `Invalid`: mapped to 404/403/409/400.   |

#### The path sandbox

The API speaks only in **wiki paths**: relative to the Moondot folder, `/`-separated, no leading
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
| `GET settings`        | `{root, rootName, layout}` (`root`: the path in Files, or `""`).      |
| `PUT settings`        | `{root}`, `{layout}` or both: sets them; returns as GET.              |
| `GET tree?path=&all=` | One folder's entries, folders first; `.md` only unless `all=1`.       |
| `GET pages`           | `{pages, images}`: every page and image (links, embeds).              |
| `GET page?path=`      | `{path, name, content, etag, mtime, permissions}` of a `.md` file.    |
| `PUT page`            | `{path, content, etag}`: saves if `etag` is the file's; else 409.     |
| `POST page`           | `{path}`: creates an empty page (409 if the name is taken).           |
| `POST folder`         | `{path}`: creates a folder.                                           |
| `POST move`           | `{from, to}`: rename and move, never over an existing name.           |
| `POST copy`           | `{from}`: duplicates as `Name (copy).md`, `Name (copy 2).md`, …       |
| `DELETE node?path=`   | Deletes into the trash bin (as Files does).                           |
| `GET search?q=`       | Results `{path, name, match: name/tag/alias/content, snippet, tags}`. |
| `GET backlinks?path=` | `{path, pages: [{path, content}], truncated}`: pages naming the page. |
| `GET recent`          | `{pages}`: the user's recent pages, newest first (below).             |
| `POST recent`         | `{path}`: a page was opened, first in the list; returns `{pages}`.    |
| `GET favorites`       | `{entries}`: the user's favourites in the folder, as `tree` entries.  |

An entry of `tree` is `{name, path, type: folder/file, kind, mime, size, mtime, permissions}`, where
`kind` is the icon's family (markdown, image, pdf, text, code, archive, file). The Moondot folder is
never one of the paths a write may change or remove.

Uploads, downloads and the images inside pages use Nextcloud's WebDAV directly, with URLs made
by `@nextcloud/router`'s `generateRemoteUrl('dav/files/<user>/…')`: they need no app code,
stream large files, and work without pretty URLs (Markdown Wiki's DAV URLs did not, parity:
B-6). Uploads send `If-None-Match: *`, so nothing is overwritten. A folder is downloaded as a
ZIP by Nextcloud's `?accept=zip`.

#### Saving and conflicts

`GET page` returns the file's etag; `PUT page` sends it back. When the file changed in between
(the Text app, a sync client, another tab), the save answers 409 with the current etag, and the
editor offers *Overwrite* or *Reload* (keeping the user's text to copy). The check and the write
hold a lock of the app's own per file (`ILockingProvider`, key `moondot/save/<file id>`), so of
two saves from the same version only one is written; Nextcloud's own file lock is taken by the
write itself and cannot cover the check. Saving writes with `File::putContent`, so Nextcloud
keeps a version. Pages over 10 MiB do not open in the editor (413). A save without `content` is
refused (an empty page is sent as `""`).

#### Search

`SearchService` finds the Moondot folder's pages with one file cache query
(`$root->searchByMime('text/markdown')`, which also finds `.markdown`) instead of walking every
folder, then:

1. matches the query against the name, then the `tags` and `aliases` (`#tag` searches the tags
   only), from `FrontmatterReader`, then the contents;
2. reads a page's content only while the result list is not full, and only up to 1 MiB of it;
3. caches what it read per user, file id and etag in Nextcloud's local memory cache
   (`ICacheFactory`), so typing does not read every page again;
4. stops at 100 results, 2 seconds or 20,000 pages, and says so in the answer (`truncated`).

The snippet is plain text (frontmatter and Markdown markup are not stripped, as in Markdown
Wiki) with the match's offsets, so that the browser can highlight it without HTML from the
server.

In the browser the box is `NcAppNavigationSearch`; while it holds a query, the results take the
tree's place (the tree's state is kept). Each key restarts a 250 ms wait; a new query aborts the
request of the last one, and only the newest answer is shown. The snippet comes as `before`,
`match`, `after` and is shown as text with the match in `<mark>`; a name or tag match is marked
in the name or the tag. Opening a result remembers its query (the last ten, in `localStorage`)
and clears the box; with the empty box focused the remembered queries are offered instead of
the tree.

`FrontmatterReader` reads only what the search needs: the block between the first two `---`
lines, the keys `tags`, `tag`, `aliases`, `alias`, as a block list, a flow list or a string
(split at commas, and tags also at spaces; a leading `#` dropped). It is not a YAML parser and
never writes.

### Frontend (`src/`)

Vue 3 with the components of `@nextcloud/vue` 9 (the layout, buttons, dialogs, action menus,
inputs), built by Vite into `app/moondot/js/` as ES modules; Mermaid, highlight.js and KaTeX are
loaded when a page needs them, in chunks of their own.

| Part                        | Does                                                              |
| --------------------------- | ----------------------------------------------------------------- |
| `main.js`, `App.vue`        | `NcContent` with `NcAppNavigation` (the tree) and `NcAppContent`. |
| `router.js`                 | `/apps/moondot/p/<wiki path>#heading`: deep links, back button.   |
| `store/wiki.js`             | Root, tree state, open page, edit state; no Vuex/Pinia needed.    |
| `api.js`                    | The calls above; one place for URLs and error messages.           |
| `components/Navigation/*`   | Search box, root block, view switch, tree (`TreeItem.vue`).       |
| `components/Search/*`       | The search box, its results and the recent searches.              |
| `search.js`                 | The query, its results (newest answer wins), recent searches.     |
| `components/Page/*`         | Toolbar and breadcrumbs, view, table of contents, prev/next.      |
| `components/Editor/*`       | CodeMirror, formatting bar, layouts, preview.                     |
| `components/Properties/*`   | The properties panel and one field component per type.            |
| `components/Dialogs/*`      | Create, rename, move, delete, unsaved changes, properties.        |
| `files/*.js`                | The file actions (`actions.js`), their names and menus (pure).    |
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

Folders load when opened; the open folders are kept in `localStorage` per Moondot folder, so a
reload or a deep link opens the tree where it was. The right-click menu and the row's `⋯` menu
are the same `NcActions` list.

**Managing files:** a row is a box holding the row's button (chevron, icon, name) and its `⋯`
menu, so no button sits in a button. The menu's actions per kind and permission are a pure list
(`files/menu.js`); the actions (`files/actions.js`) ask in a dialog, call the API, then reload
the loaded folders, move the open folders along (`store.renamed`) and replace the URL when the
item shown moved. Before an item holding the page being edited moves or goes, the unsaved
changes dialog asks. Uploads (the create menu, a row's menu, files dragged from the computer,
folders walked with `webkitGetAsEntry`) make the folders first and send each file with
`If-None-Match: *`; taken names are reported, never overwritten. Dragging a row sets the
dragged entry in the store; a folder row accepts it unless it is the folder itself or below
it, and opens after 700 ms of hovering.

#### Rendering

- marked with GFM (tables, task lists, strikethrough, autolinks), `breaks` off, as Markdown
  Wiki, and footnotes (`marked-footnote`; their `footnote-…` ids are the only ids kept besides
  the headings').
- Heading ids: one slug function and one counter for the renderer and the table of contents
  (Markdown Wiki's could disagree, parity: B-15). The contents list h1 to h3.
- Images: relative paths resolve from the page's folder, `/…` from the Moondot folder, and become
  WebDAV URLs; paths that leave the root stay as they are and do not load.
- Links: a relative link to a page opens it in the app (with its `#heading`); a relative link to
  another file opens its download; external links open in a new tab with `rel=noopener`.
- DOMPurify with its HTML profile, without `style`, `form`, `input` (but the task lists'
  disabled check boxes), `iframe`, `id`/`name` outside the headings (no clobbering of the app's
  DOM).
- Ticking tasks: marked's task boxes get the class `moondot-task` with a nonce of the
  rendering, so the sanitiser keeps the class on them only (a page's own HTML cannot make a
  box). Which character a box stands for is proven, not guessed: `markdown/tasks.js` proposes
  candidates (`[ ]` after a list marker), and the one whose flip renders with exactly that box
  flipped is it (look-alikes in indented code or HTML blocks, and footnotes rendered at the end,
  are told apart this way); no proof, no tick. The tick is saved with the etag of the version
  shown; on a conflict nothing is written and the page is shown as it is now (the task may have
  moved or been copied, so the user ticks again). Opened callouts and the focused box stay so
  across the new rendering.
- Mermaid with `securityLevel: 'strict'`, re-rendered only when a diagram's source changed (not
  on every keystroke) and when the theme switches between light and dark.
- Math (`$…$`, `$$…$$`, Obsidian's rules) becomes placeholders holding the source, drawn by
  KaTeX after DOMPurify (KaTeX's output needs `style` attributes, which the sanitiser removes)
  with `trust: false` (no `\href`, `\htmlClass` and the like) and `maxSize` 20em; KaTeX's
  style sheet and fonts come with its chunk, on the first page with a formula. An inline
  formula ends at the first `$` that could close it: a `$` that cannot (after a space, before a
  digit) or a backtick ends the attempt, so prices and code spans stay as they are. `*` and `_`
  inside a formula are not emphasis (marked's `emStrongMask` hook). In a table a `|` in a
  formula is written `\|`, as in Obsidian.

#### The editor

**CodeMirror 6** (`@codemirror/view`, `state`, `commands`, `language`, `search`,
`autocomplete`) replaces Markdown Wiki's plain text area; there is no WYSIWYG mode. The Markdown
language (`@codemirror/lang-markdown` with `markdownLanguage`, GFM) highlights headings,
emphasis and strong, strikethrough, links and images, autolinks, lists and task lists, tables,
blockquotes, inline code, horizontal rules and HTML blocks (with the HTML language). Fenced code
blocks are highlighted in their own language (`@codemirror/language-data`, loaded per language
when a page uses it); the frontmatter as YAML (`@codemirror/lang-yaml`'s `yamlFrontmatter`) when
the editor shows it (see Properties); footnotes (`[^1]` and their definitions) by a small Lezer
extension of our own, as GFM's parser has none. The highlight style uses Nextcloud's CSS
variables, so it follows the light and dark theme, also when it switches while editing.

The editor brings what CodeMirror has: undo and redo, the search in the page (Ctrl+F), line
wrapping, lists continued on Enter, Tab and Shift+Tab indenting list items, bracket closing.
The formatting bar of Markdown Wiki stays (parity: E-2, E-3), as pure functions in
`markdown/format.js` from (text, selection) to (changes, selection), applied as one CodeMirror
transaction, so each is one undo step; its shortcuts too (Ctrl+S, Ctrl+B, Ctrl+I, Ctrl+K).

**Layouts:** *Editor*, *Preview*, *Side by side*, *Editor above preview*, *Preview above
editor*, chosen in the editor's toolbar and remembered per user (the API's settings, so on every
device). Without a choice, a screen of 768 pixels and more starts with *Editor above preview*;
a narrower one shows one at a time with an Editor / Preview switch. The layout is decided when
the editor opens and changes only when the user changes it: resizing the window, typing or the
content's length never switch it (Markdown Wiki's side by side came and went with the width).
The preview renders as the view does (code highlighted with highlight.js, Mermaid), at most
every 300 ms while typing, keeps its scroll position, and its links work.

Leaving with unsaved changes asks first (the dialog of Markdown Wiki), also on the router's
navigation and when the tab is closed. The editor is the page's URL with `?edit`; Escape leaves
it (after the autocomplete and the search had their turn), Tab outside a list item moves the
focus on, as in a form. A *Contents* menu lists the h1 to h3 of the text being edited and moves
the cursor to one.

**Links and attachments:** after `](` the autocomplete offers every other page as a relative
link (spaces and brackets percent-encoded, which the renderer decodes), after `](page.md#` or
`](#` that page's heading ids. A file pasted or dropped into the editor gets a placeholder
link at once; it is uploaded with WebDAV into the folder `attachments` beside the page (made
when missing; a taken name gets a number: `name 1.png`, `name 2.png`, ...; a pasted picture is
named "Pasted image" with the date and time, as in Obsidian), then the placeholder becomes
`![name](attachments/name)` for a picture or `[name](attachments/name)` for another file. While
an upload or a save is on its way, the page counts as unsaved, and saving waits for uploads.

### Properties (Obsidian's frontmatter)

A page *has properties* when its first line is `---` and a later line is `---` (or `...`), as in
Obsidian. `frontmatter/split.js` cuts the file into three byte-exact strings: the opening and
closing fences with their line ends, the YAML between them, and the body.

**Reading:** the YAML is parsed with the `yaml` library (YAML 1.2, core schema). Each top-level
key becomes a property; its type is, in this order:

1. `tags`, `aliases`, `cssclasses` (and the old `tag`, `alias`, `cssclass`): lists (a text is
   cut at commas, tags at spaces too, as Obsidian reads it);
2. the type Obsidian recorded in the vault, when the Moondot folder (or a folder above the page, up
   to the root) has `.obsidian/types.json`, which the API reads with the page (`text`, `multitext`,
   `number`, `checkbox`, `date`, `datetime`, `tags`, `aliases`);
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
date, date and time), with a menu to change its type (the value converted as far as it goes) or
remove it, and *Add property* (a name and a type). The
editor holds the body alone; the frontmatter is written back on save. *Edit as YAML* in the
panel's menu shows the frontmatter in the editor instead (highlighted as YAML), for what the
fields cannot express; the panel then waits until the editor is closed.

**Writing:** `frontmatter/properties.js` changes only what changed. The YAML is cut into one block per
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
user's locale. The app ships in English, German (informal, as Nextcloud's `de`) and Polish,
in `app/moondot/l10n/` (Nextcloud's `.js` and `.json` per language); `tests/js/l10n.test.js`
fails when a text has no translation or a translation loses a placeholder.

## Tests

| Level  | Tool                                    | Covers                                                                          |
| ------ | --------------------------------------- | ------------------------------------------------------------------------------- |
| PHP    | PHPUnit, `nextcloud/ocp` interfaces     | The sandbox (every rejected path), services, controllers' status codes, search. |
| JS     | Vitest (jsdom)                          | Frontmatter round trips, rendering, slugs, the toc, formatting, components.     |
| Static | Psalm, php-cs-fixer, ESLint             | Nextcloud's coding standards.                                                   |
| Server | dawid/ci-actions `nextcloud-app-server` | Install, enable, routes and `tests/server/check.py` on Nextcloud 32 and 35.     |
| E2E    | Playwright                              | The browser against a real Nextcloud in Docker (below).                         |

The PHP tests use fakes of the Files API that behave as Nextcloud's do: the same exceptions,
`getRelativePath()` returning null outside, `get()` refusing `..`; those answers were recorded
against a real Nextcloud (`tests/server/check.py` checks the same cases through HTTP).

The end-to-end tests start the official `nextcloud` image with the built app mounted, seed a Moondot
folder (tests/e2e/fixtures: nested folders, long names, frontmatter of every type, code, Mermaid,
images, links), and run Playwright in Microsoft's Playwright image on the same Docker network. Each
slice of the work adds its cases, with screenshots before (Markdown Wiki) and after.

## Building and releasing

- `npm ci && npm run build` writes `app/moondot/js/`; the folder is not committed.
- CI (`.forgejo/workflows/ci.yml`): PHP lint, PHPUnit per Nextcloud version, the coding
  standards and Psalm, ESLint, Vitest, the build, markdownlint, the server check and
  the end-to-end tests.
- Releases as in the owner's other apps: the release bot (or the owner) tags `vX.Y.Z` from the
  Conventional Commits and `CHANGELOG.md`; `.forgejo/workflows/release.yml` builds the frontend,
  packs `app/moondot` with the built `js/` and the licence, and hands that archive to
  `dawid/ci-actions`' `nextcloud-app-release` (signed and on the app store once the store's key
  and token are set).

## Wikilinks

Obsidian's `[[Page]]`, `[[Page|text]]`, `[[Page#Heading]]`, `[[Page#^block]]` and `[[#Heading]]`,
and the embeds `![[image.png]]` and `![[image.png|300]]`, in the view and the preview
(`src/markdown/wikilinks.js`, a `marked` extension):

- **Found by name** anywhere in the Moondot folder, as Obsidian: case ignored, with or without
  `.md`; `[[Garden/Plan]]` matches the paths ending so; of several matches the one in the linking
  page's folder wins, then the shortest path. The names are the ones `GET pages` lists (pages and
  images); other files are linked as written, from the page's folder.
- **Rendered as ordinary links** from the Moondot folder (`/Projects/Plan.md#heading`), which the
  sanitiser's link rewriting turns into the app's links and WebDAV URLs, as written links are.
  `#Heading` goes to the heading's id (one slug as the page's headings): of several headings
  with that text the first, and of Obsidian's `#Part#Heading` the last part only. A block
  reference (`#^id`) goes to the page, as blocks have no ids here. `[[x]](url)` and wikilinks
  inside a link's text stay Markdown links.
- **A link to no page** is shown fainter; a click opens *New page* with its name, in
  the linking page's folder (or the folder it names, when that holds pages).
- **Embeds:** images are shown, sized by `|width` or `|widthxheight`; an embedded page
  (`![[Page]]`) is a link for now (transclusion is later).
- **Editor:** after `[[` the pages complete by the shortest text that finds them again (the
  name, else with folders, else `../Plan`), after `![[` the images too, after `[[Page#` that
  page's headings.
- **The index** (`GET pages`) is loaded once and kept; after a file action it is asked for
  again while the old one serves. Names are looked up in a map built once per index. A page
  without `[[` is shown without waiting for it.
- **Renaming** a page does not change the wikilinks (nor the relative links) to it; that is
  *Rename-safe links* in [docs/ROADMAP.md](docs/ROADMAP.md). Links by name keep working as long
  as the name stays. Backlinks count wikilinks too (below).

## Backlinks

Under each page, *Linked from* lists the pages with a link to it, in tree order, with their
folders; nothing is shown when there are none. What counts is exactly what a reader can follow:
a link or wikilink (also a page embed) that the view opens as this page. Links in code, HTML
comments and the frontmatter do not count, as they are not links in the view (Obsidian also
counts the frontmatter's `[[links]]`, which the properties panel does not show as links).

- **One set of rules:** which page a link goes to depends on the linking page's folder and, for a
  wikilink, on every name in the Moondot folder (above). The server does not repeat these rules and
  parses no Markdown: `GET backlinks?path=` returns the other pages whose text holds the page's name
  without its extension (case ignored, also percent-encoded or as HTML character references), with
  their text, and the browser renders each as the view does and keeps those with an `a[data-page]`
  of this page (`src/backlinks.js`). So of two `Plan.md` in the Moondot folder each gets only the
  links that go to it.
- **No index of our own:** `BacklinkService` finds the pages as the search does (one file cache
  query) and keeps the text it read in Nextcloud's local memory cache per user, file id and
  etag (pages up to 64 KiB), so an edit or a rename counts the next time a page is shown. It
  reads up to 1 MiB of a page and stops at 200 candidates, 4 MiB of text, 3 seconds or 20,000
  pages, and says so (`truncated`; the view then says that not every page was searched).
- Asked for each page shown, after the page itself; the view never waits for it.

## Recent pages and favourites

Above the tree, two sections that fold (remembered in the browser): **Favourites** (open at
first) and **Recent pages** (folded at first, so the tree stays where it was). A section with
nothing in it is not shown.

- **Favourites are Nextcloud's own**, the ones Files' star sets: a favourite in Moondot is one in
  Files and the other way round, on every device, and Files' *Favorites* view lists the Moondot
  folder's too. No list of our own is kept. The page's toolbar has a star, and each row's menu has
  *Add to favourites* (files and folders). The browser sets it as Files does, with WebDAV's
  `PROPPATCH` of `oc:favorite`, so Nextcloud's events and activities are the same (a property
  refused inside the 207 answer is an error too); `GET favorites` reads them on the server
  (`ITagManager`, the `files` tags of the user; of the user's first 5,000) and lists all those
  inside the Moondot folder, folders first, so the list also says which entries are favourites. The
  alternative, a list in the user's app config, would be a second kind of favourite that Files does
  not know.
- **Recent pages** are the last ten pages opened, per user, in the user's app config
  (`recent_pages`, lazy): kept with the root's file id, so another root starts a new list.
  The view reports each page it shows (`POST recent`); a move, rename or delete through the app
  updates the list (best effort: the action never fails for it), and pages gone otherwise are
  left out when the list is read. They are not Nextcloud's *Recent* files, which are the ones
  *changed* lately, not the ones read.
- Both are asked for again after a file action and for another root; of each list only the
  answer of the newest request is kept, so a slow answer never replaces a newer list.

## Beyond parity

Features Markdown Wiki lacks that fit Markdown pages in Nextcloud, ranked by use against effort (S:
a day or less, M: a few days, L: a week or more). **v1** are in the first release; *later* waits for
the owner's word. Nothing here is Obsidian-specific.

The *later* items and more, ranked again after the first release, are in
[docs/ROADMAP.md](docs/ROADMAP.md).

| Rank | Feature                                                                                                                 | Effort | Release |
| ---- | ----------------------------------------------------------------------------------------------------------------------- | ------ | ------- |
| 1    | Warning when the page changed elsewhere since it was opened (etag on save; Overwrite or Reload)                         | S      | v1      |
| 2    | Markdown syntax highlighting in the editor (CodeMirror 6, above), highlighted code in the preview                       | M      | v1      |
| 3    | Editor layouts, remembered per user (above)                                                                             | S      | v1      |
| 4    | Light and dark theme following Nextcloud's, in the editor, the code and the diagrams                                    | S      | v1      |
| 5    | Deep links to pages and headings, the browser's back button                                                             | S      | v1      |
| 6    | Search with the match highlighted, tags and aliases searchable, `#tag`                                                  | S      | v1      |
| 7    | Images and files by paste or drop into the editor: uploaded into an `attachments` folder beside the page, link inserted | M      | v1      |
| 8    | Link autocomplete: after `](` the folder's pages (and their headings after `#`), written as relative links              | M      | v1      |
| 9    | Table of contents also while editing, and from 1024 pixels on (Markdown Wiki: from 1281)                                | S      | v1      |
| 10   | Keyboard shortcuts: `/` focuses the search, `e` edits, Escape leaves the editor; CodeMirror's own (above)               | S      | v1      |
| 11   | Print: a print style sheet (navigation and toolbars hidden), so the browser prints or saves the page as PDF             | S      | v1      |
| 12   | Translations (German, Polish), every text through `t()`                                                                 | S      | v1      |
| 13   | Recent pages (the last ten opened, per user) and favourite pages (Nextcloud's favourites, shared with Files)            | M      | later   |
| 14   | Page history from Nextcloud's file versions: list, show, compare with the current text, restore                         | M      | later   |
| 15   | Backlinks: the pages that link to this one (a scan like the search's, cached per etag)                                  | M      | later   |
| 16   | Rename-safe links: moving or renaming a page offers to update the relative links to it in the other pages               | L      | later   |
| 17   | Task lists that can be ticked in the view (written back with the etag check)                                            | S      | later   |
| 18   | Scrolling the preview with the editor in the two-pane layouts                                                           | M      | later   |
| 19   | Sharing: *Share* opens the page in Files' sharing; a public, read-only rendering of a shared folder                     | S / L  | later   |
| 20   | Export of a page or folder as HTML or PDF on the server                                                                 | L      | later   |

## Differences from Markdown Wiki

Kept on purpose: the formatting bar and its texts, the views Markdown and All files, the toc of
h1 to h3, the search over names and contents, the dialogs and their texts.

Changed, as fixes: the tree's long names (B-1), CSRF on every write (S-1), the sandbox and its
clean errors (S-2), sanitising (S-3), the search's cost (S-4), the DAV URLs (B-6), conflicts on
save (B-10), the delete dialog naming the trash bin (B-11), one sort order (B-17), a phone
layout (M-1), deep links and the back button (R-1), a layout that does not change with the
window's width (E-9). Changed, as improvements: CodeMirror for the text area (E-1). New: the
properties panel, tags and aliases in the search, and the v1 features of Beyond parity.
