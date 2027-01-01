#!/usr/bin/env bash
# SPDX-FileCopyrightText: 2026 Dawid Ciepiela
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# The end-to-end tests against a real Nextcloud: tests/e2e/run.sh [NEXTCLOUD_VERSION] [-- PLAYWRIGHT ARGS]
#
# Needs Docker and the built frontend (npm run build). Starts the official nextcloud:<version>-apache
# image (SQLite), puts the app in with docker cp, seeds tests/e2e/fixtures as the admin's files,
# and runs Playwright in Microsoft's image (of package.json's @playwright/test, checked) on
# the same Docker network, from this checkout (its node_modules: npm ci first). Everything it
# started is removed at the end. Screenshots go to tests/e2e/screenshots/.
set -euo pipefail

cd "$(dirname "$0")/../.."
version=${1:-35}
shift || true
[ "${1:-}" = "--" ] && shift
[ -f app/moondot/js/moondot-main.mjs ] || { echo "Build the frontend first: npm run build" >&2; exit 1; }
# Microsoft's image of the Playwright in package.json: Renovate updates both in one pull request
# (renovate.json, group "Playwright"); the browsers in the image must be the ones it expects.
image="mcr.microsoft.com/playwright:v1.66.1-noble"
declared=$(sed -n 's/.*"@playwright\/test": "\([0-9.]*\)".*/\1/p' package.json)
installed=$(node -p "require('./node_modules/@playwright/test/package.json').version" 2>/dev/null || echo "$declared")
for playwright in "$declared" "$installed"; do
  case "$image" in
    *":v$playwright-noble") ;;
    *) echo "The Playwright image ($image) is not of @playwright/test $playwright (package.json $declared, installed $installed): update both, then npm ci" >&2; exit 1 ;;
  esac
done
name="moondot-e2e-$$"
password="e2e-$(od -An -N8 -tx1 /dev/urandom | tr -d ' \n')"

# shellcheck disable=SC2329 # run by the trap
cleanup() {
  docker rm -f -v "$name-nc" > /dev/null 2>&1 || true
  docker network rm "$name" > /dev/null 2>&1 || true
}
trap cleanup EXIT

docker network create "$name" > /dev/null
# As www-data from the start: the image's entrypoint then installs Nextcloud without su, which
# fails in some nested or rootless container runtimes ("su: Authentication failure").
docker run -d --name "$name-nc" --network "$name" --network-alias nc --user www-data \
  -e SQLITE_DATABASE=nc -e NEXTCLOUD_ADMIN_USER=admin -e NEXTCLOUD_ADMIN_PASSWORD="$password" \
  -e NEXTCLOUD_TRUSTED_DOMAINS=nc "docker.io/library/nextcloud:$version-apache" > /dev/null

occ() { docker exec -u www-data "$name-nc" php occ "$@"; }
echo "Waiting for Nextcloud $version to install ..."
for _ in $(seq 1 300); do
  if occ status --output=json 2> /dev/null | grep -q '"installed":true'; then break; fi
  [ "$(docker inspect -f '{{.State.Running}}' "$name-nc")" = true ] || break
  sleep 3
done
occ status --output=json | grep -q '"installed":true' || { docker logs "$name-nc" | tail -40; exit 1; }

docker cp app/moondot "$name-nc:/var/www/html/custom_apps/moondot"
docker cp tests/e2e/fixtures/Notebook "$name-nc:/var/www/html/data/admin/files/Notebook"
docker exec -u root "$name-nc" chown -R www-data:www-data /var/www/html/custom_apps/moondot /var/www/html/data/admin/files/Notebook
occ app:disable firstrunwizard > /dev/null 2>&1 || true
occ app:enable moondot
occ files:scan admin > /dev/null

set +e
docker run --rm --network "$name" --ipc=host -v "$PWD:/work" -w /work \
  -e NC_URL=http://nc -e NC_USER=admin -e NC_PASSWORD="$password" -e NEXTCLOUD_VERSION="$version" \
  "$image" npx playwright test -c tests/e2e "$@"
status=$?
set -e

if docker exec "$name-nc" grep -q '"app":"moondot".*"level":[34]' /var/www/html/data/nextcloud.log 2> /dev/null; then
  echo "nextcloud.log has errors of the app:" >&2
  docker exec "$name-nc" grep '"app":"moondot"' /var/www/html/data/nextcloud.log | tail -5 >&2
  exit 1
fi
exit $status
