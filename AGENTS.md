# Moondot

The Nextcloud app `moondot`: Markdown pages from one folder of the user's Nextcloud Files (the
*Moondot folder*), with a navigation tree, a rendered view, an editor with preview, search, file
management, and a panel for Obsidian's properties (YAML frontmatter). The design is in `DESIGN.md`.

## Layout

- `app/moondot/`: the app as servers install it (`appinfo/`, `lib/` PHP, `templates/`, `img/`,
  `css/`; `js/` is built, not committed).
- `src/`: the Vue 3 frontend (`@nextcloud/vue`), built by Vite into `app/moondot/js/`.
- `tests/php/`: PHPUnit (no Nextcloud, no network), `tests/js/`: Vitest, `tests/e2e/`: Playwright
  against a real Nextcloud in Docker, `tests/server/check.py`: the API on a real Nextcloud (CI's
  job `server`).
- `docs/`: the details the README links to; `docs/parity.md` the behaviour this app keeps.
- `composer.json` and `package.json`: development tools; the installed app needs neither.

## Checks

Run what CI runs for what you changed, and look at each exit code (the full list is in
`docs/developer.md`):

```bash
composer install                                          # PHP 8.6: php:8.6-cli-alpine, as CI
find app -name '*.php' -print0 | xargs -0 -n1 php -l
vendor/bin/phpunit
composer cs:check && composer psalm
npx --yes markdownlint-cli2 "*.md" "docs/**/*.md"
python3 tests/server/check.py                             # against a real Nextcloud, see docs
```

New Psalm findings are fixed, not added to `psalm-baseline.xml`. PHP is formatted by
`composer cs:fix`; a reformatting is a commit of its own.

## Conventions

- Commit messages: one line, Conventional Commits with the area as scope (`feat(tree): …`,
  `fix(editor): …`, `docs: …`, `chore: …`), which the release bot reads. A change comes with its
  README or `docs/` text and an entry under `## Unreleased` in `CHANGELOG.md` (Keep a Changelog:
  `### Added`, `### Changed`, `### Fixed`).
- Markdown: lines of at most 100 characters (tables excepted), tables aligned.
- PHP, JavaScript, Vue and CSS indented with tabs (`.editorconfig`).
- Every source file starts with `SPDX-License-Identifier: AGPL-3.0-or-later`.
- The repository stays generic: no deployment-specific host names or setups.
- Pictures (PNG) are in Git LFS (`.gitattributes`).
