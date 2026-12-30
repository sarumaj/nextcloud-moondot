# Roadmap

What Moondot could do next, beyond [parity](parity.md) and the first release's features in
[DESIGN.md](../DESIGN.md#beyond-parity). Each item is ranked by value for the people using a
Markdown wiki in Nextcloud against its effort (S: a day or less, M: a few days, L: a week or
more). *Pick* means the item needs a decision first (scope, a dependency, or a change to the
"files stay files" rule).

## Done

| Feature                                                                | Where                                 |
| ---------------------------------------------------------------------- | ------------------------------------- |
| Table of contents of the page (h1 to h3), also while editing           | view, editor's Contents menu          |
| Footnotes                                                              | view and preview (`marked-footnote`)  |
| Find and replace in the page                                           | editor, Ctrl+F (CodeMirror's search)  |
| Conflict safety: a page changed elsewhere is never overwritten unasked | editor (etag on save)                 |
| Print or save as PDF                                                   | print style sheet                     |
| Phone layout                                                           | single pane, drawer navigation        |
| Search in names, tags, aliases and contents; recent searches           | search box                            |
| Link autocomplete after `](`, headings after `#`                       | editor                                |
| Images and files by paste or drop                                      | editor (`attachments/` beside a page) |
| German (du and Sie) and Polish                                         | `l10n/`                               |

## Ranked

| Rank | Feature                                                                                                                     | Value  | Effort | Notes                                                                                                  |
| ---- | --------------------------------------------------------------------------------------------------------------------------- | ------ | ------ | ------------------------------------------------------------------------------------------------------ |
| 1    | **Nextcloud Unified Search provider**: pages by name, tag and content in the header's search                                | high   | S      | `IProvider` over the existing `SearchService`; results open the page                                   |
| 2    | **Callouts** (`> [!note]`, `[!warning]`, foldable `[!tip]-`) rendered as Obsidian does                                      | high   | S      | a `marked` extension, styled with Nextcloud's colours; seen as plain quotes in the review              |
| 3    | **Math** (`$…$`, `$$…$$`) with KaTeX                                                                                        | medium | S      | loaded on demand like Mermaid; `\` escapes kept                                                        |
| 4    | **Backlinks**: the pages that link to this one, under the page                                                              | high   | M      | a scan like the search's, cached per etag; relative links and, once added, wikilinks                   |
| 5    | **Recent pages and favourites**: the last ten opened per user; Nextcloud's favourites (shared with Files) in the navigation | high   | M      | recent in the user's app config; favourites through the tags API                                       |
| 6    | **Task lists ticked in the view**, written back with the etag check                                                         | medium | S      | one line changed in place                                                                              |
| 7    | **Word count and reading time** in the editor's status and the view's footer                                                | low    | S      |                                                                                                        |
| 8    | **Tag index**: every tag with its pages; `#tag` chips lead there                                                            | medium | M      | from the search's scan                                                                                 |
| 9    | **Page history** from Nextcloud's file versions: list, show, compare, restore                                               | high   | M      | the versions DAV API; a diff view                                                                      |
| 10   | **Templates and a new page from a template** (a `Templates` folder in the wiki, `{{date}}` and `{{title}}`)                 | medium | M      |                                                                                                        |
| 11   | **Daily notes**: today's page in a chosen folder, from a template                                                           | medium | S      | after 10                                                                                               |
| 12   | **Wikilinks** `[[Page]]`, `[[Page#Heading]]`, `[[Page\|text]]` with autocomplete                                            | high   | M      | *Pick*: DESIGN.md leaves Obsidian's links out; resolved by name like Obsidian (shortest path)          |
| 13   | **Rename-safe links**: moving or renaming a page offers to update the links to it                                           | high   | L      | after 4 (same scan); relative links and wikilinks                                                      |
| 14   | **Embeds** `![[Page]]` and `![[image.png]]`                                                                                 | medium | M      | after 12                                                                                               |
| 15   | **Smart Picker and link previews**: a page as a rich link in Talk, Text, Deck (reference provider)                          | medium | M      | `IReferenceProvider` + a small widget                                                                  |
| 16   | **Table helpers** in the editor: add/remove row and column, align, format the table                                         | medium | M      |                                                                                                        |
| 17   | **Scroll sync** between editor and preview in the two-pane layouts                                                          | low    | M      |                                                                                                        |
| 18   | **Accessibility audit** (axe in the e2e tests, screen reader pass, focus order of dialogs and tree)                         | high   | M      | keyboard use is covered; no automated audit yet                                                        |
| 19   | **Performance for very big wikis** (10 000 pages): virtualised tree and folder lists, a search index in app data            | medium | L      | *Pick*: an index breaks "no index of our own"; 500 pages are fine today                                |
| 20   | **Share a page**: Files' share dialog from the page; a public read-only rendering of a shared folder                        | high   | S / L  | the dialog is S; a public wiki (no login) is L and needs its own security review                       |
| 21   | **Export** of a page or folder as HTML or PDF on the server                                                                 | low    | L      | *Pick*: print to PDF covers a page today                                                               |
| 22   | **Collaborative editing**: Nextcloud Text's live sessions, or a lock while a page is open in an editor                      | medium | L      | *Pick*: a lock (WebDAV locks, `files_lock`) is M; real-time co-editing is L+                           |
| 23   | **Offline and PWA**: open recent pages without a connection, queue saves                                                    | low    | L      | *Pick*: Nextcloud's session and CSRF make offline writes hard; the desktop client covers files offline |
| 24   | **Graph view** of the links                                                                                                 | low    | M      | *Pick*: popular in Obsidian, little use in a family wiki                                               |

Rank 1–3 and 6–7 are quick wins; 4 and 5 are the most asked-for features of wikis and
Obsidian-like tools. They are the next pull requests.
