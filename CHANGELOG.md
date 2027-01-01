# Changelog

<!-- markdownlint-disable MD013 -->

## Unreleased

## 0.2.0 - 2027-01-01

### Changed

- **view:** Moondot speaks its own words instead of Markdown Wiki's (the README's Terms): the
  *Moondot folder* instead of the wiki root, *New page* instead of New Markdown file, Nextcloud's
  search lists *Moondot pages*. The navigation's header shows the folder's name and path with a
  button to change it; the first run asks to choose a folder for Moondot. The settings and the
  API are unchanged: the chosen folder, the URLs and links stay as they were.

## 0.1.0 - 2026-12-31

### Added

- **api:** the wiki's JSON API on Nextcloud's Files API: the wiki root and the editor layout per
  user; a folder's entries; every page; reading a page with its etag and Obsidian's property types;
  saving only over the version that was read (else a conflict with the current etag); creating
  pages and folders; moving, duplicating and deleting (into the trash bin); searching names, tags,
  aliases and contents. Every path stays inside the wiki root; every write follows the user's
  permissions (a read-only share can be read, not changed) and Nextcloud's CSRF check.
- **view:** the wiki in the browser: the wiki root chosen with Nextcloud's folder picker; a tree
  of the root with folders first, Markdown files only or all files; pages rendered with GitHub
  Flavored Markdown, highlighted code, Mermaid diagrams and images from the wiki; contents from
  1024 px wide; breadcrumbs; previous and next page; a folder's entries; another file's relative
  path; every page and folder at its own URL, with the back button.
- **editor:** pages are edited in CodeMirror with full Markdown highlighting (headings, emphasis,
  links, lists and task lists, tables, quotes, footnotes, HTML; fenced code in its own language;
  the frontmatter as YAML) in Nextcloud's light or dark colours; five layouts (editor, preview,
  side by side, editor above or below the preview), remembered per user and never switched by the
  window's width; one pane at a time with a switch on a phone; Markdown Wiki's formatting bar and
  shortcuts; the contents while editing; saving only over the version that was opened, with
  Overwrite or Reload when the page changed elsewhere; the unsaved changes dialog before leaving
  in any way; link autocomplete for pages and headings; pasted or dropped files uploaded into an
  `attachments` folder beside the page and linked.
- **view:** footnotes (`[^1]`) are rendered, with links to them and back.
- **files:** pages, folders and files are managed in the tree: a "+" menu and each row's menu
  (its `⋯` button or a right click) create pages and folders (in a folder chosen in the dialog),
  upload files and whole folders, rename (a page keeps `.md`), copy the path or a Markdown link,
  move (never a folder into itself), duplicate, download (a folder as a ZIP), show the properties
  (a folder's files and folders counted) and delete into the trash bin; rows are dragged onto
  folders to move them, and files dragged from the computer are uploaded. Uploads never
  overwrite; the page shown follows a rename or move; changes not saved are asked about first.
- **search:** a search box at the top of the navigation finds pages by name, tag (`#tag` for
  tags only), alias and content, 250 ms after typing; the results show the folder, the content
  around the match or the tag that matched, with the match marked; a result opens the page and
  clears the search; Escape or × clears it; the arrow keys move through the results; the last ten
  searches whose result was opened are offered when the empty box has the focus.

- **properties:** Obsidian's properties (the YAML frontmatter) in a panel above the page that
  folds: tags as chips that search for the tag, aliases, lists, numbers, check boxes, dates and
  times in the user's locale, typed as the vault recorded them (`.obsidian/types.json`) or by
  their value; in the editor a field per type, a menu to change the type or remove the property,
  Add property and Edit as YAML. Only what changed is written back: the other properties keep
  their bytes, comments and order; YAML that does not parse is shown as a warning and edited as
  text; nested values are shown as read-only YAML and kept.
- **keyboard:** `/` focuses the search (opening the navigation on a phone), `e` edits the page
  shown, Escape leaves the editor (asking about unsaved changes first); none of them while typing
  in a field, with Ctrl, Alt or Cmd, or while a dialog or menu is open.
- **print:** a print style sheet: the page alone (no header, navigation, toolbar or contents),
  black on white over as many sheets as it needs, with the addresses of outside links, so the
  browser prints it or saves it as PDF.
- **l10n:** German and Polish translations of every text.
- **release:** each release as `moondot-X.Y.Z.tar.gz` (with the built frontend) on the
  repository's releases, signed and on the Nextcloud app store once its key and token are set;
  the README with screenshots.
- **l10n:** formal German (*Deutsch (Sie)*, `de_DE`) next to the informal one; Nextcloud picks
  it by the user's language setting.
- **app store:** the name, summary and description in German and Polish too.
- **search:** Nextcloud's unified search (the header's search, Ctrl+K) finds the wiki's pages
  by name, tag, alias and content; a result opens the page in the app.
- **view:** Obsidian's callouts (`> [!note] Title`): its types and aliases in their colours and
  icons, any other type drawn as a note, foldable with `+` (open) or `-` (closed), nested; a
  heading in a closed callout is opened when the contents or a link go to it.
- **view:** Obsidian's wikilinks: `[[Page]]`, `[[Page|text]]`, `[[Page#Heading]]`,
  `[[Page#^block]]` (to the page) and `[[#Heading]]`, found by name anywhere in the wiki (case
  ignored, the page's own folder first, then the shortest path); embedded images
  (`![[photo.png|300]]`); a link to no page is fainter and creates the page on a click. The
  editor completes page names after `[[`, images after `![[` and headings after `#`. `GET pages`
  lists the wiki's images too.
- **view:** math with KaTeX: `$…$` in the text and `$$…$$` displayed, by Obsidian's rules (a
  price such as "$5 and $6" stays text, `\$` is a dollar sign); KaTeX and its fonts are loaded
  only for pages with a formula; a formula with an error shows its source in red.
- **view:** task lists are ticked in the view (mouse or keyboard; each box is named by its
  task): the box's own character is changed in the file, written only over the version shown.
  When the page was changed elsewhere, nothing is written and the page is shown as it is now.
  Read-only pages and the editor's preview keep their boxes for reading.
- **view, editor:** a page's word count and reading time (200 words a minute) under the page;
  the editor shows the words as you type (the reading time as its tooltip). Frontmatter,
  comments, link targets, formulas and Markdown's marks are not counted (the rendered text is);
  words are found by the browser's word segmentation, so languages without spaces count too.
- **view:** backlinks: under each page, "Linked from" lists the pages with a wikilink or a
  Markdown link to it: the pages are rendered as the view renders them, so exactly the links a
  reader can follow count (wikilinks by name from the linking page's folder, Markdown links by
  path; not in code, comments or the frontmatter). Asked again for each page shown, so edits and
  renames count at once. New API `GET backlinks?path=`: the other pages that hold the page's
  name, with their text (cached per etag; at most 200 pages, 4 MiB, 3 seconds: `truncated`).

- **navigation:** favourites and recent pages above the tree. Favourites are Nextcloud's own
  (Files' star): set by the star in the page's toolbar or *Add to favourites* in a row's menu
  (pages, other files and folders), and shown in Files too. Recent pages are the last ten opened,
  per user, kept on the server for each wiki root; they follow a rename or move. New API: `GET
  recent`, `POST recent`, `GET favorites`.

### Fixed

- **properties:** the × of a tag or list item is a small round button inside its chip again,
  not a large one that made the chip twice as tall.
- **editor:** on a phone, Save and Cancel stay whole in one row with the layout switch; a long
  status text gives way instead.
- **view:** a page that starts with an h1 saying its name no longer shows the name twice (and
  not twice in the table of contents).
- **view:** a file other than a page, opened by a link in the Markdown view, is shown with its
  download instead of "This file was not found."
- **files:** renaming, moving or deleting the page open in the editor no longer fails with "is
  locked" now and then: Nextcloud locks the file while the view that replaces the editor reads
  it, so a write refused as locked is tried again (after 0.25, 0.75 and 1.5 s).
- **tree:** a long file or folder name no longer pushes the navigation sideways: it is cut with an
  ellipsis and shown whole on hover (markdown-wiki's bug).
