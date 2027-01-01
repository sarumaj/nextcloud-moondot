# Parity with Markdown Wiki

What [Markdown Wiki][upstream] 0.1.2 (`markdown_wiki`) does, recorded on 2026-12-29 in
Nextcloud 35.0.4 (the official `nextcloud:35-apache` image) with Playwright (Chromium,
1280×800, and 390×844 for the phone), with a demo wiki of nested folders, long names, a page
with Obsidian properties, code, a Mermaid diagram, a table, task lists and an image; and read
from its source (commit `003f42b`). Moondot keeps every item marked **keep**; items marked
**fix** are bugs it does not keep, **new** what it adds; **own words** marks behaviour it keeps
in its own terms (the README's [Terms](../README.md#terms)). Texts in quotes are the exact English
strings of Markdown Wiki.

[upstream]: https://github.com/JoaoMSacramento/markdown-wiki

## First run and the wiki root

![First run](parity/upstream-01-first-run.png)

| Id  | Behaviour                                                                                                                                                                  | Moondot           |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| W-1 | Without a root the main area says "Configure your Wiki", "Choose a folder from your Nextcloud Files to use as the root of your Markdown Wiki." and has "Choose Wiki Root". | keep, own words   |
| W-2 | The root is chosen with Nextcloud's file picker ("Choose Wiki Root", button "Select folder"); it is per user.                                                              | keep, own words   |
| W-3 | The picker also lets files be picked, which the server then refuses.                                                                                                       | fix: folders only |
| W-4 | Files' top folder (`/`) cannot be the root ("Wiki Root cannot be the root of your Files.").                                                                                | keep, own words   |
| W-5 | The navigation shows "Wiki Root", the root's name and path, and "Change Wiki Root".                                                                                        | keep, own words   |
| W-6 | Changing the root with unsaved changes asks first.                                                                                                                         | keep              |

![The root picker](parity/upstream-02-root-picker.png)

## Navigation tree

![After choosing the root: the folder view](parity/upstream-03-root-set-folder-view.png)

| Id   | Behaviour                                                                                                                                                                                                                    | Moondot                                          |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| T-1  | The tree shows the root's folders and pages, folders first, then by name (case and accents ignored).                                                                                                                         | keep                                             |
| T-2  | View switch "Markdown" (every folder, `.md` files) and "All files" (every file); the open folders stay open.                                                                                                                 | keep                                             |
| T-3  | Folders load when opened; a click on a folder opens or closes it and makes it the current folder.                                                                                                                            | keep                                             |
| T-4  | A click on a page opens it; on another file shows its name, type, "Relative path" and "Copy relative path".                                                                                                                  | keep                                             |
| T-5  | The open page is highlighted; opening a page opens its folders and scrolls it into view (vertically).                                                                                                                        | keep                                             |
| T-6  | Icons by kind: folder, Markdown, image, PDF, text, code, archive, other.                                                                                                                                                     | keep                                             |
| T-7  | Hidden files (`.name`) are listed.                                                                                                                                                                                           | keep                                             |
| T-8  | Empty states: "Loading...", "No Markdown files found.", "No files found.".                                                                                                                                                   | keep                                             |
| B-1  | **The bug:** each row is as wide as the longest name, and opening a folder or a page scrolls the tree sideways to the end of the longest name: the chevrons, icons and the start of every other name leave the pane (below). | fix: ellipsis and tooltip, no sideways scrolling |
| B-17 | The tree sorts names without numbers in mind, the folder view with them ("10" before or after "9").                                                                                                                          | fix: one natural order                           |
| T-9  | The open folders, the view and the selection are forgotten on reload.                                                                                                                                                        | fix: kept per root                               |

The bug, after opening `Notes` and the long page in it, and then the long folder (the tree's
`scrollLeft` was 506 of 796 pixels):

![Long name: the tree scrolled sideways](parity/upstream-06b-long-name-bug.png)

![Long folder name](parity/upstream-06c-long-folder-bug.png)

Moondot, the same steps (checked by `tests/e2e/navigation.spec.js`: `scrollLeft` 0, no row
beyond the pane):

![Moondot: long names cut, the tree in place](parity/moondot-long-names.png)

## A page

![A page](parity/upstream-04-page-view.png)

![Moondot: a page](parity/moondot-page.png)

| Id   | Behaviour                                                                                                           | Moondot              |
| ---- | ------------------------------------------------------------------------------------------------------------------- | -------------------- |
| P-1  | The toolbar has breadcrumbs (root, folders, the file's name with `.md`); a breadcrumb opens that folder.            | keep                 |
| P-2  | The page's title is the file name without `.md`, above the content.                                                 | keep                 |
| P-3  | GFM: tables, strikethrough, autolinks, task lists (shown, not clickable); single line breaks do not break.          | keep                 |
| P-4  | Code is highlighted (highlight.js, the common languages; a fence without language is guessed).                      | keep                 |
| P-5  | `mermaid` code fences become diagrams, in the light or dark theme of Nextcloud, re-drawn when it changes.           | keep                 |
| P-6  | Images: relative paths from the page's folder, `/…` from the root, loaded from the user's files.                    | keep                 |
| P-7  | A relative link to a `.md` page opens it in the app (with `#heading`); `#heading` alone scrolls.                    | keep                 |
| P-8  | "Show contents" / "Hide contents": a table of contents "On this page" of h1 to h3, the current heading highlighted. | keep                 |
| P-9  | The contents are hidden on screens up to 1280 pixels wide.                                                          | fix: shown from 1024 |
| P-10 | "← Previous" / "Next →" with the neighbouring pages' names, in tree order.                                          | keep                 |
| P-11 | Previous and next depend on which folders happen to be loaded.                                                      | fix: every page      |
| P-12 | Relative links to other files (`file.pdf`, `page` without `.md`) navigate the browser away to a broken URL.         | fix: download, page  |
| P-13 | External links open in the same tab.                                                                                | fix: new tab         |
| B-15 | The contents and the headings can get different ids (two counters).                                                 | fix                  |
| P-14 | The URL never changes: no deep links, the back button leaves the app.                                               | fix: R-1             |

## Properties (frontmatter)

| Id  | Behaviour                                                                                        | Moondot                               |
| --- | ------------------------------------------------------------------------------------------------ | ------------------------------------- |
| F-1 | The YAML frontmatter is rendered as Markdown: a rule, then its lines as text and a list (below). | fix: the properties panel (DESIGN.md) |
| F-2 | Search finds text in the frontmatter as content.                                                 | keep, and tags and aliases as such    |

![Frontmatter rendered as Markdown](parity/upstream-05-frontmatter-raw.png)

Moondot (checked by `tests/e2e/properties.spec.js`):

![Moondot: the properties of a page](parity/moondot-properties-view.png)

![Moondot: the properties in the editor](parity/moondot-properties-editor.png)

## Editing

![Editing in split mode](parity/upstream-07-edit-split.png)

| Id   | Behaviour                                                                                                                                                                                               | Moondot                                                                      |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| E-1  | "Edit" opens a plain text area; modes "Markdown", "Split" (the default every time), "Preview".                                                                                                          | keep the modes as layouts; CodeMirror with Markdown highlighting (DESIGN.md) |
| E-2  | The bar: B, I, S, H1, H2, H3, "• List", "1. List", "☑ List", "Quote", "Link", "Image", "</>", a language list and "Code", "Diagram ▾" (Flowchart, Sequence diagram, Class diagram, State diagram), "―". | keep                                                                         |
| E-3  | Without a selection the bar inserts placeholders ("bold text", "italic text", "strikethrough text", "code", "link text", "image").                                                                      | keep                                                                         |
| E-4  | Ctrl/Cmd+S saves; Ctrl/Cmd+B, I, K bold, italic, link.                                                                                                                                                  | keep                                                                         |
| E-5  | Status "Unsaved changes", "Saving...", "Saved", "Save failed"; "Save" only when changed; "Cancel".                                                                                                      | keep                                                                         |
| E-6  | After saving the editor stays open.                                                                                                                                                                     | keep                                                                         |
| E-7  | "Unsaved changes" dialog ("Keep editing", "Discard changes") before leaving the page in any way; the browser asks on closing the tab.                                                                   | keep                                                                         |
| B-10 | A save overwrites changes made elsewhere in between (no version check).                                                                                                                                 | fix: conflict dialog                                                         |
| E-8  | Mermaid is drawn again on every keystroke in split mode; links in the split preview do nothing.                                                                                                         | fix                                                                          |
| E-9  | Split puts editor and preview side by side; on narrower windows the toolbar wraps, and which layout one gets depends on the width at the moment.                                                        | fix: five layouts, remembered, never switched by themselves                  |

![Unsaved changes](parity/upstream-07c-discard-dialog.png)

Moondot, side by side (checked by `tests/e2e/editor.spec.js`, which also checks the other
layouts, the highlighting, saving, the conflict and the dialog):

![Moondot: the editor side by side](parity/moondot-editor.png)

![Moondot: Markdown highlighting](parity/moondot-editor-syntax.png)

![Moondot: the editor in the dark theme](parity/moondot-editor-dark.png)

![Moondot: changed elsewhere](parity/moondot-conflict.png)

![Moondot: unsaved changes](parity/moondot-unsaved.png)

![Moondot: the editor on a phone](parity/moondot-editor-phone.png)

## Creating and managing files

![The create menu](parity/upstream-09-create-menu.png)

| Id   | Behaviour                                                                                                                                                        | Moondot                   |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| M-2  | "+" ("Create"): "New Markdown file", "New folder", "Upload file", "Upload folder", into the current folder.                                                      | keep, own words           |
| M-3  | The create dialog: a name ("File name" / "Folder name"), "Create in" with a folder tree, "Cancel", "Create"; `.md` added.                                        | keep                      |
| M-4  | A new page opens in the editor; a new folder opens in the tree and the folder view.                                                                              | keep                      |
| M-5  | Right-click menu of a folder: Open; New Markdown file, New folder, Upload file, Upload folder; Rename, Copy path, Move, Duplicate, Download; Properties, Delete. | keep, own words           |
| M-6  | Of a page: Open, Open in editor; Rename, Copy path, Copy Markdown link, Move, Duplicate, Download; Properties, Delete.                                           | keep                      |
| M-7  | Of another file: Open; Rename, Copy path, Move, Duplicate, Download; Properties, Delete.                                                                         | keep                      |
| M-8  | Rename keeps `.md`; Move has a folder tree and refuses a folder into itself; Duplicate names "X (copy).md", "X (copy 2).md".                                     | keep                      |
| M-9  | Drag and drop in the tree moves (a closed folder opens after 700 ms); files dropped from the computer are uploaded.                                              | keep                      |
| M-10 | "Properties": name, type, path, size, MIME type, modified; for folders the counts and total size.                                                                | keep                      |
| B-11 | Delete says "This action cannot be undone." but the file goes to the trash bin.                                                                                  | fix: says the trash bin   |
| M-11 | A name containing `..` anywhere ("v1..2.md") is refused.                                                                                                         | fix: only `.` and `..`    |
| M-12 | Downloading a folder fails.                                                                                                                                      | fix: as ZIP               |
| M-13 | Duplicate gives no feedback and hides errors.                                                                                                                    | fix                       |
| M-14 | Messages appear as a toast for 4 seconds.                                                                                                                        | keep (Nextcloud's toasts) |

![The create dialog](parity/upstream-09b-create-dialog.png)

![The right-click menu of a page](parity/upstream-10-context-menu.png)

![All files](parity/upstream-11-all-files.png)

![Another file selected](parity/upstream-11b-resource.png)

Moondot (checked by `tests/e2e/files.spec.js`):

![Moondot: the create dialog](parity/moondot-create.png)

![Moondot: a row's menu and Move](parity/moondot-move.png)

![Moondot: Delete names the trash bin](parity/moondot-delete.png)

![Moondot: properties](parity/moondot-properties.png)

## Search

![Search](parity/upstream-08-search.png)

| Id  | Behaviour                                                                                                     | Moondot                                     |
| --- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| S-5 | "Search..." at the top of the navigation, 250 ms after typing; Escape or "×" clears it.                       | keep                                        |
| S-6 | Pages (`.md`) whose name or content contains the text, case ignored; name hits first; at most 100.            | keep                                        |
| S-7 | A result shows the name, its folder ("." for the root) and, for content, about 180 characters around the hit. | keep, the hit highlighted                   |
| S-8 | A click opens the page and clears the search.                                                                 | keep                                        |
| S-9 | "Recent searches" (up to 10, in the browser) with "Clear all" and "×" each, when the empty box has the focus. | keep, only searches whose result was opened |
| S-4 | Every search reads every page in full.                                                                        | fix: DESIGN.md, Search                      |

Moondot (checked by `tests/e2e/search.spec.js`):

![Moondot: a content hit, marked](parity/moondot-search.png)

![Moondot: a tag search](parity/moondot-search-tag.png)

![Moondot: recent searches](parity/moondot-search-recent.png)

## Phone

![A phone](parity/upstream-12-mobile.png)

![Moondot: a phone](parity/moondot-phone.png)

| Id  | Behaviour                                                                         | Moondot                            |
| --- | --------------------------------------------------------------------------------- | ---------------------------------- |
| M-1 | The navigation stays 280 pixels wide; the page is squeezed into the rest (above). | fix: a drawer, as Nextcloud's apps |

## Security and robustness

| Id  | Behaviour                                                                                                | Moondot                       |
| --- | -------------------------------------------------------------------------------------------------------- | ----------------------------- |
| S-1 | Every API route, also the writes, has `#[NoCSRFRequired]`; the browser sends no CSRF token.              | fix                           |
| S-2 | Paths are checked by their text only; `..` reaches Nextcloud, whose refusal is a 500.                    | fix                           |
| S-3 | DOMPurify's defaults let pages bring `style`, forms and ids into the app's page.                         | fix                           |
| B-6 | WebDAV URLs are built with `generateUrl`: without pretty URLs images, uploads, moves and downloads fail. | fix                           |
| R-1 | No routing.                                                                                              | fix: `/apps/moondot/p/<path>` |
| L-1 | No translations: every text is English in the code.                                                      | fix: `t()`                    |

## Beyond parity: keyboard, print, translations, phones

Moondot (checked by `tests/e2e/polish.spec.js`):

![Moondot: the search on a phone](parity/moondot-phone-search.png)

![Moondot: a page printed](parity/moondot-print.png)

![Moondot: in German](parity/moondot-german.png)
