<?php

declare(strict_types=1);

// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace OCA\Moondot\Service;

use OCA\Moondot\AppInfo\Application;
use OCA\Moondot\Exception\WikiException;
use OCP\Config\IUserConfig;
use OCP\Files\InvalidPathException;
use OCP\Files\NotFoundException;
use OCP\Files\NotPermittedException;
use OCP\ITagManager;

/**
 * A user's recent pages and favourites in the wiki.
 *
 * - Recent: the last pages opened, newest first, in the user's app config (one entry, with the
 *   root they belong to: another root starts a new list). Pages gone are left out when read.
 * - Favourites: Nextcloud's own (the tag Files' star sets, so both show the same), of the files
 *   and folders inside the wiki. They are set through WebDAV as Files does (`oc:favorite`).
 *
 * @psalm-import-type Entry from WikiService
 */
class QuickAccessService {
	public const KEY_RECENT = 'recent_pages';
	public const MAX_RECENT = 10;
	/**
	 * The user's favourites looked at most (each is found by its id): all of a wiki are listed,
	 * so that the list says which entries are favourites.
	 */
	public const MAX_FAVORITES = 5000;

	public function __construct(
		private IUserConfig $config,
		private ITagManager $tagManager,
		private WikiService $wiki,
	) {
	}

	/**
	 * The recent pages that are still there, newest first.
	 *
	 * @return list<string>
	 */
	public function recent(Wiki $wiki, string $uid): array {
		$paths = [];
		foreach ($this->stored($wiki, $uid) as $path) {
			try {
				$wiki->page($path);
				$paths[] = $path;
			} catch (WikiException) {
				// gone, or no longer a page
			}
		}
		return $paths;
	}

	/**
	 * Puts a page first in the recent pages.
	 *
	 * @return list<string> the recent pages
	 * @throws WikiException when it is not a page of the wiki
	 */
	public function visit(Wiki $wiki, string $uid, string $path): array {
		$wiki->page($path);
		$paths = array_values(array_filter($this->stored($wiki, $uid), fn (string $p) => $p !== $path));
		array_unshift($paths, $path);
		$this->store($wiki, $uid, array_slice($paths, 0, self::MAX_RECENT));
		return $this->recent($wiki, $uid);
	}

	/** After a move or rename: the recent pages at or below $from go along. */
	public function moved(Wiki $wiki, string $uid, string $from, string $to): void {
		$stored = $this->stored($wiki, $uid);
		$paths = array_map(fn (string $p) => Paths::isWithin($p, $from) ? $to . substr($p, strlen($from)) : $p, $stored);
		// A page moved onto the name of one deleted outside the app is there once.
		$paths = array_values(array_unique($paths));
		if ($paths !== $stored) {
			$this->store($wiki, $uid, $paths);
		}
	}

	/** After a delete: the recent pages at or below $path are gone (a new page there is new). */
	public function deleted(Wiki $wiki, string $uid, string $path): void {
		$stored = $this->stored($wiki, $uid);
		$paths = array_values(array_filter($stored, fn (string $p) => !Paths::isWithin($p, $path)));
		if ($paths !== $stored) {
			$this->store($wiki, $uid, $paths);
		}
	}

	/**
	 * The user's favourites inside the wiki (not the root itself), folders first, by name; of
	 * the first MAX_FAVORITES favourites of the user.
	 *
	 * @return list<Entry>
	 */
	public function favorites(Wiki $wiki, string $uid): array {
		$ids = $this->tagManager->load('files', [], false, $uid)->getFavorites();
		$entries = [];
		foreach (array_slice(is_array($ids) ? $ids : [], 0, self::MAX_FAVORITES) as $id) {
			try {
				$node = $wiki->root()->getFirstNodeById((int)$id);
			} catch (NotFoundException|NotPermittedException|InvalidPathException) {
				continue;
			}
			$entry = $node === null ? null : $this->wiki->entry($wiki, $node);
			if ($entry !== null) {
				$entries[] = $entry;
			}
		}
		usort($entries, WikiService::compareEntries(...));
		return $entries;
	}

	/** @return list<string> */
	private function stored(Wiki $wiki, string $uid): array {
		$value = $this->config->getValueArray($uid, Application::APP_ID, self::KEY_RECENT, [], true);
		if (($value['root'] ?? null) !== $this->rootId($wiki) || !is_array($value['paths'] ?? null)) {
			return [];
		}
		return array_values(array_filter($value['paths'], fn ($p) => is_string($p) && $p !== '' && Paths::isValid($p)));
	}

	/** @param list<string> $paths */
	private function store(Wiki $wiki, string $uid, array $paths): void {
		$this->config->setValueArray($uid, Application::APP_ID, self::KEY_RECENT, ['root' => $this->rootId($wiki), 'paths' => $paths], true);
	}

	/** The root the list belongs to: its file id, which stays when the root folder is renamed. */
	private function rootId(Wiki $wiki): int {
		return (int)$wiki->root()->getId();
	}
}
