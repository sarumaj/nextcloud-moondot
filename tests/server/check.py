#!/usr/bin/env python3
# SPDX-FileCopyrightText: 2026 Dawid Ciepiela
# SPDX-License-Identifier: AGPL-3.0-or-later
"""The app's API on a real Nextcloud (CI's job server, dawid/ci-actions' nextcloud-app-server).

    NEXTCLOUD_URL=http://nc NEXTCLOUD_USER=admin NEXTCLOUD_PASSWORD=... python3 tests/server/check.py

Checks over HTTP what the PHP tests check with fakes of the Files API, so that the fakes'
answers stay those of Nextcloud: the path sandbox, the etag check on save (also after a
change through WebDAV), create, move, copy, delete, search, CSRF, and a read-only share.
Standard library only; it makes a folder and a user with random names, and removes what it
made at the end, also after a failure.
"""

from __future__ import annotations

import base64
import json
import os
import secrets
import sys
import threading
import urllib.error
import urllib.parse
import urllib.request

URL = os.environ.get("NEXTCLOUD_URL", "http://localhost:8080").rstrip("/")
USER = os.environ.get("NEXTCLOUD_USER", "admin")
PASSWORD = os.environ.get("NEXTCLOUD_PASSWORD", "admin")
SUFFIX = secrets.token_hex(4)
READER = "moondot-reader-" + SUFFIX
READER_PASSWORD = "Reader-" + secrets.token_hex(8)
FOLDER = "Moondot-check-" + SUFFIX
API = URL + "/index.php/apps/moondot/api/v1"
failures: list[str] = []


def request(method: str, url: str, body: bytes | None = None, *, user: str = USER, password: str = PASSWORD,
            headers: dict[str, str] | None = None) -> tuple[int, bytes, dict[str, str]]:
    auth = base64.b64encode(f"{user}:{password}".encode()).decode()
    all_headers = {"Authorization": "Basic " + auth, **(headers or {})}
    req = urllib.request.Request(url, data=body, method=method, headers=all_headers)
    try:
        with urllib.request.urlopen(req, timeout=60) as response:
            return response.status, response.read(), dict(response.headers)
    except urllib.error.HTTPError as error:
        return error.code, error.read(), dict(error.headers)


def api(method: str, endpoint: str, data: dict | None = None, **query: str) -> tuple[int, dict]:
    """The app's API as a client with basic auth (OCS-APIRequest stands in for the CSRF token)."""
    user = query.pop("_user", USER)
    password = query.pop("_password", PASSWORD)
    url = API + "/" + endpoint + ("?" + urllib.parse.urlencode(query) if query else "")
    body = json.dumps(data).encode() if data is not None else None
    status, raw, _ = request(method, url, body, user=user, password=password,
                             headers={"OCS-APIRequest": "true", "Content-Type": "application/json",
                                      "Accept": "application/json"})
    try:
        return status, json.loads(raw or b"{}")
    except json.JSONDecodeError:
        return status, {"raw": raw.decode(errors="replace")[:200]}


def dav(method: str, path: str, body: bytes | None = None, user: str = USER) -> int:
    url = URL + "/remote.php/dav/files/" + urllib.parse.quote(user) + "/" + urllib.parse.quote(path)
    return request(method, url, body)[0]


def ocs(method: str, path: str, data: dict[str, str]) -> tuple[int, dict]:
    url = URL + "/ocs/v2.php/" + path + "?format=json"
    status, raw, _ = request(method, url, urllib.parse.urlencode(data).encode(),
                             headers={"OCS-APIRequest": "true",
                                      "Content-Type": "application/x-www-form-urlencoded"})
    return status, json.loads(raw or b"{}")


def check(name: str, condition: bool, detail: object = "") -> None:
    print(("ok   " if condition else "FAIL ") + name + ("" if condition else f": {detail}"))
    if not condition:
        failures.append(name)


def main() -> int:
    made_user = False
    try:
        made_user = run()
    finally:
        if made_user:
            request("DELETE", URL + "/ocs/v2.php/cloud/users/" + READER, headers={"OCS-APIRequest": "true"})
        dav("DELETE", FOLDER)
    print(f"{len(failures)} failed" if failures else "all passed")
    return 1 if failures else 0


def run() -> bool:
    """The checks; whether the reader's account was made (for the clean-up)."""
    check(f"MKCOL {FOLDER}", dav("MKCOL", FOLDER) == 201)
    for folder in (f"{FOLDER}/Wiki", f"{FOLDER}/Wiki/Notes", f"{FOLDER}/Wiki/Shared"):
        check(f"MKCOL {folder}", dav("MKCOL", folder) == 201)
    dav("PUT", f"{FOLDER}/Wiki/Home.md", b"# Home\n")
    dav("PUT", f"{FOLDER}/Wiki/Notes/Recipes.md", b"---\ntags: [food, family]\n---\n# Recipes\nPancakes.\n")
    dav("PUT", f"{FOLDER}/Wiki/a.txt", b"text")
    dav("PUT", f"{FOLDER}/Wiki/Shared/Read.md", b"# Read only\n")
    dav("PUT", f"{FOLDER}/Outside.md", b"secret")

    status, _ = api("PUT", "settings", {"root": f"/{FOLDER}/Wiki"}, )
    check("settings: set the root", status == 200, status)
    check("settings: the top folder is refused", api("PUT", "settings", {"root": "/"})[0] == 400)
    check("settings: a missing folder", api("PUT", "settings", {"root": "/Nope-moondot"})[0] == 404)
    check("settings: a file", api("PUT", "settings", {"root": f"/{FOLDER}/Outside.md"})[0] == 400)
    check("settings: a layout", api("PUT", "settings", {"layout": "above"})[1].get("layout") == "above")

    # Nextcloud's CSRF check: a write without the token (and without OCS-APIRequest) is refused.
    status, _, _ = request("PUT", API + "/settings", b'{"layout":"side"}', headers={"Content-Type": "application/json"})
    check("CSRF: refused without the token", status == 412, status)

    status, tree = api("GET", "tree")
    check("tree: folders first", [e["name"] for e in tree.get("entries", [])] == ["Notes", "Shared", "Home.md"], tree)
    check("tree: all files", "a.txt" in [e["name"] for e in api("GET", "tree", all="1")[1].get("entries", [])])
    check("tree: a folder inside", api("GET", "tree", path="Notes")[1]["entries"][0]["path"] == "Notes/Recipes.md")
    check("tree: parent refused", api("GET", "tree", path="..")[0] == 400)
    check("pages", api("GET", "pages")[1].get("pages") == ["Home.md", "Notes/Recipes.md", "Shared/Read.md"])
    check("pages: the images", api("GET", "pages")[1].get("images") == [])

    status, page = api("GET", "page", path="Home.md")
    check("page: read", status == 200 and page.get("content") == "# Home\n", page)
    for path, expected in (("../Outside.md", 400), ("Notes/../../Outside.md", 400), (f"/{FOLDER}/Outside.md", 400),
                           ("Nope.md", 404), ("a.txt", 400), ("Notes%2F..%2F..%2FOutside.md", 404)):
        check(f"page: {path} refused", api("GET", "page", path=path)[0] == expected, api("GET", "page", path=path))

    status, saved = api("PUT", "page", {"path": "Home.md", "content": "# Home\nmine\n", "etag": page["etag"]})
    check("save: with the etag", status == 200 and saved.get("etag") != page["etag"], saved)
    check("save: an old etag is a conflict", api("PUT", "page", {"path": "Home.md", "content": "x", "etag": page["etag"]})[0] == 409)
    dav("PUT", f"{FOLDER}/Wiki/Home.md", b"# Changed in WebDAV\n")
    status, conflict = api("PUT", "page", {"path": "Home.md", "content": "lost?", "etag": saved["etag"]})
    check("save: a change through WebDAV is a conflict", status == 409 and conflict.get("etag"), conflict)
    check("save: the WebDAV change is kept", api("GET", "page", path="Home.md")[1].get("content") == "# Changed in WebDAV\n")

    # Two saves from the same version at once: one is written, the other is a conflict (or
    # finds the first still saving), never both.
    etag = api("GET", "page", path="Home.md")[1]["etag"]
    statuses: list[int] = []
    def save(text: str) -> None:
        statuses.append(api("PUT", "page", {"path": "Home.md", "content": text, "etag": etag})[0])
    threads = [threading.Thread(target=save, args=(f"# Save {i}\n",)) for i in range(4)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    check("save: concurrent saves, one wins", statuses.count(200) == 1 and all(s in (200, 409, 423) for s in statuses), statuses)
    check("save: without content", api("PUT", "page", {"path": "Home.md", "etag": etag})[0] == 400)

    check("create: a page", api("POST", "page", {"path": "Notes/New.md"})[0] == 201)
    check("create: taken", api("POST", "page", {"path": "Notes/New.md"})[0] == 409)
    check("create: not a page", api("POST", "page", {"path": "Notes/New.txt"})[0] == 400)
    check("create: outside", api("POST", "page", {"path": "../Escape.md"})[0] == 400)
    check("create: a folder", api("POST", "folder", {"path": "Moved"})[0] == 201)
    check("create: a name Nextcloud refuses", api("POST", "folder", {"path": ".htaccess"})[0] == 400)
    check("move: into itself", api("POST", "move", {"from": "Notes", "to": "Notes/Inner"})[0] == 400)
    check("move: over a name", api("POST", "move", {"from": "Notes/New.md", "to": "Home.md"})[0] == 409)
    status, moved = api("POST", "move", {"from": "Notes", "to": "Moved/Notes"})
    check("move: a folder", status == 200 and moved.get("path") == "Moved/Notes", moved)
    check("move: the root", api("POST", "move", {"from": "", "to": "x"})[0] == 400)
    status, copy = api("POST", "copy", {"from": "Home.md"})
    check("copy", status == 201 and copy.get("name") == "Home (copy).md", copy)
    check("delete", api("DELETE", "node", path="Home (copy).md")[0] == 200)
    check("delete: gone", api("GET", "page", path="Home (copy).md")[0] == 404)
    check("delete: the root", api("DELETE", "node", path="")[0] == 400)

    status, found = api("GET", "search", q="pancakes")
    hit = (found.get("results") or [{}])[0]
    check("search: content", status == 200 and hit.get("match") == "content" and hit.get("snippet", {}).get("match") == "Pancakes", found)
    check("search: #tag", [r["path"] for r in api("GET", "search", q="#food")[1].get("results", [])] == ["Moved/Notes/Recipes.md"])
    check("search: nothing outside", api("GET", "search", q="secret")[1].get("results") == [])

    # Backlinks: the pages that name a page, read again after a change (etag).
    dav("PUT", f"{FOLDER}/Wiki/Linking.md", b"[[Recipes]] and [read](Shared/Read.md)\n")
    status, back = api("GET", "backlinks", path="Moved/Notes/Recipes.md")
    check("backlinks: a page naming it", status == 200 and [p["path"] for p in back.get("pages", [])] == ["Linking.md"], back)
    check("backlinks: with the text", api("GET", "backlinks", path="Shared/Read.md")[1].get("pages", [{}])[0].get("content", "").startswith("[[Recipes]]"))
    dav("PUT", f"{FOLDER}/Wiki/Linking.md", b"No links now.\n")
    check("backlinks: after a change", api("GET", "backlinks", path="Moved/Notes/Recipes.md")[1].get("pages") == [])
    check("backlinks: outside", api("GET", "backlinks", path="../Outside.md")[0] == 400)

    # Recent pages (per user, follow a move) and favourites (Nextcloud's, set as Files does).
    check("recent: a visit", api("POST", "recent", {"path": "Home.md"})[1].get("pages") == ["Home.md"])
    check("recent: not a page", api("POST", "recent", {"path": "a.txt"})[0] == 400)
    api("POST", "recent", {"path": "Moved/Notes/Recipes.md"})
    api("POST", "move", {"from": "Moved", "to": "Kitchen"})
    check("recent: after a move", api("GET", "recent")[1].get("pages") == ["Kitchen/Notes/Recipes.md", "Home.md"])
    favorite = b'<?xml version="1.0"?><d:propertyupdate xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns"><d:set><d:prop><oc:favorite>1</oc:favorite></d:prop></d:set></d:propertyupdate>'
    check("favorites: PROPPATCH", dav("PROPPATCH", f"{FOLDER}/Wiki/Home.md", favorite) == 207)
    dav("PROPPATCH", f"{FOLDER}/Outside.md", favorite)
    status, favorites = api("GET", "favorites")
    check("favorites: inside the wiki only", status == 200 and [e["path"] for e in favorites.get("entries", [])] == ["Home.md"], favorites)
    api("POST", "move", {"from": "Kitchen", "to": "Moved"})

    # A folder shared read-only with another user: readable, every write refused with 403.
    status, _ = ocs("POST", "cloud/users", {"userid": READER, "password": READER_PASSWORD})
    check("share: the reader's account", status == 200, status)
    if status != 200:
        return False
    status, share = ocs("POST", "apps/files_sharing/api/v1/shares",
                        {"path": f"/{FOLDER}/Wiki/Shared", "shareType": "0", "shareWith": READER, "permissions": "1"})
    check("share: created", status == 200, share)
    reader = {"_user": READER, "_password": READER_PASSWORD}
    check("share: reader sets the root", api("PUT", "settings", {"root": "/Shared"}, **reader)[0] == 200)
    status, page = api("GET", "page", path="Read.md", **reader)
    check("share: reader reads", status == 200 and page["permissions"]["update"] is False, page)
    check("share: reader may not save", api("PUT", "page", {"path": "Read.md", "content": "x", "etag": page.get("etag", "")}, **reader)[0] == 403)
    check("share: reader may not create", api("POST", "page", {"path": "New.md"}, **reader)[0] == 403)
    check("share: reader may not delete", api("DELETE", "node", path="Read.md", **reader)[0] == 403)
    check("share: reader may not move", api("POST", "move", {"from": "Read.md", "to": "Other.md"}, **reader)[0] == 403)
    check("share: reader may not duplicate", api("POST", "copy", {"from": "Read.md"}, **reader)[0] == 403)
    return True


if __name__ == "__main__":
    sys.exit(main())
