# Moondot: developer's guide

The design is in [DESIGN.md](../DESIGN.md); this page says how to build and check the app.

## Layout

| Path                     | Holds                                                                  |
| ------------------------ | ---------------------------------------------------------------------- |
| `app/moondot/appinfo/`   | `info.xml`, `routes.php`                                               |
| `app/moondot/lib/`       | The PHP: `Controller/` (page and JSON API), `Service/` (the logic)     |
| `app/moondot/templates/` | The page's template                                                    |
| `src/`                   | The frontend (Vue 3, `@nextcloud/vue`), built into `app/moondot/js/`   |
| `tests/php/`             | PHPUnit, with an in-memory fake of the Files API (`FilesTestCase.php`) |
| `tests/js/`              | Vitest: the frontend's logic (paths, rendering, frontmatter)           |
| `tests/e2e/`             | Playwright in a browser against a real Nextcloud (`run.sh`)            |
| `tests/server/check.py`  | The API on a real Nextcloud over HTTP                                  |
| `stubs/`                 | What Psalm and PHPUnit need of Nextcloud's server classes              |

## Checks

What CI runs (`.forgejo/workflows/ci.yml`), with PHP 8.6 as there (any PHP 8.4 or later with
`mbstring` and `zip` does; `docker.io/library/php:8.6-cli-alpine` with them is CI's):

```bash
npm ci
npm run lint && npm test && npm run build
composer install
find app -name '*.php' -print0 | xargs -0 -n1 php -l
vendor/bin/phpunit
composer cs:check && composer psalm
npx --yes markdownlint-cli2 "*.md" "docs/**/*.md"
```

`app/moondot/appinfo/info.xml` is checked against `https://apps.nextcloud.com/schema/apps/info.xsd`
(`xmllint --noout --schema`). CI also runs the tests against every Nextcloud from `min-version`
to `max-version` (`nextcloud/ocp` of each branch).

The built frontend (`app/moondot/js/`, `app/moondot/css/`) is not in Git: build it before the app
is installed anywhere (`npm run build`, which empties both folders first, or `npm run dev` to
rebuild on every change).

## In a browser

`tests/e2e/run.sh [version]` (or `npm run e2e`) starts the official `nextcloud:<version>-apache`
image (35 by default), installs the built app, seeds `tests/e2e/fixtures/` as the admin's files
and runs the Playwright tests in Microsoft's Playwright image on the same Docker network; it
removes everything it started and fails when `nextcloud.log` has errors of the app. Screenshots go
to `tests/e2e/screenshots/`. It needs Docker and `npm ci` first. CI runs it on Nextcloud 32 and 35.

## A real Nextcloud

CI's job `server` installs the app on Nextcloud 32 and 35 with PostgreSQL and runs
`tests/server/check.py`. Locally, any Nextcloud with the app in `custom_apps/moondot` does, for
example the official image:

```bash
docker network create moondot
docker run -d --name moondot-nc --network moondot -e SQLITE_DATABASE=nc \
  -e NEXTCLOUD_ADMIN_USER=admin -e NEXTCLOUD_ADMIN_PASSWORD=admin-password \
  -e NEXTCLOUD_TRUSTED_DOMAINS=moondot-nc \
  -v "$PWD/app/moondot:/var/www/html/custom_apps/moondot" nextcloud:35-apache
docker exec -u www-data moondot-nc php occ app:enable moondot
docker run --rm --network moondot -v "$PWD/tests/server:/t:ro" -e NEXTCLOUD_URL=http://moondot-nc \
  -e NEXTCLOUD_USER=admin -e NEXTCLOUD_PASSWORD=admin-password python:3-slim python3 /t/check.py
```

The check makes a folder `Moondot-check` and a user `moondot-reader` (for a read-only share) and
removes both at the end. The API needs Nextcloud's CSRF token from a browser; a client with basic
authentication sends `OCS-APIRequest: true` instead, as the check does.

## Releasing

The release bot tags `vX.Y.Z` from the Conventional Commits (`.cz.toml`): it moves
`## Unreleased` of `CHANGELOG.md` to `## X.Y.Z - YYYY-MM-DD` and writes the version into
`app/moondot/appinfo/info.xml`. By hand it is the same two steps in one commit, then the tag.
The tag starts `.forgejo/workflows/release.yml`: it builds the frontend, packs `app/moondot`
(without the source maps) with the licence as `moondot-X.Y.Z.tar.gz`, and attaches it to the
tag's release with the version's changelog section as its text. With the repository secrets
`NC_APP_SIGNING_KEY` (the app store certificate's private key) and `NC_APPSTORE_TOKEN` the
archive is signed and published on the Nextcloud app store; the variable `NC_APPSTORE=false`
keeps it off the store.

Renovate updates `@playwright/test` and the Playwright image in `tests/e2e/run.sh` in one pull
request (`renovate.json`, group "Playwright"); `run.sh` refuses to run an image of another
version than the package's.
