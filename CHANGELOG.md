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
