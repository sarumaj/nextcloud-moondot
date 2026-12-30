# Changelog

<!-- markdownlint-disable MD013 -->

## Unreleased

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

### Fixed

- **tree:** a long file or folder name no longer pushes the navigation sideways: it is cut with an
  ellipsis and shown whole on hover (markdown-wiki's bug).
