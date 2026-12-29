# Moondot: developer's guide

The design is in [DESIGN.md](../DESIGN.md); this page says how to build and check the app.

## Layout

| Path                     | Holds                                                                  |
| ------------------------ | ---------------------------------------------------------------------- |
| `app/moondot/appinfo/`   | `info.xml`, `routes.php`                                               |
| `app/moondot/lib/`       | The PHP: `Controller/` (page and JSON API), `Service/` (the logic)     |
| `app/moondot/templates/` | The page's template                                                    |
| `tests/php/`             | PHPUnit, with an in-memory fake of the Files API (`FilesTestCase.php`) |
| `tests/server/check.py`  | The API on a real Nextcloud over HTTP                                  |
| `stubs/`                 | What Psalm and PHPUnit need of Nextcloud's server classes              |

## Checks

What CI runs (`.forgejo/workflows/ci.yml`), with PHP 8.6 as there (any PHP 8.4 or later with
`mbstring` and `zip` does; `docker.io/library/php:8.6-cli-alpine` with them is CI's):

```bash
composer install
find app -name '*.php' -print0 | xargs -0 -n1 php -l
vendor/bin/phpunit
composer cs:check && composer psalm
npx --yes markdownlint-cli2 "*.md" "docs/**/*.md"
```

`app/moondot/appinfo/info.xml` is checked against `https://apps.nextcloud.com/schema/apps/info.xsd`
(`xmllint --noout --schema`). CI also runs the tests against every Nextcloud from `min-version`
to `max-version` (`nextcloud/ocp` of each branch).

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
