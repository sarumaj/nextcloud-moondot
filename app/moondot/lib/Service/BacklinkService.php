<?php

declare(strict_types=1);

// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace OCA\Moondot\Service;

use OCP\Files\File;
use OCP\Files\GenericFileException;
use OCP\Files\InvalidPathException;
use OCP\Files\NotFoundException;
use OCP\Files\NotPermittedException;
use OCP\ICache;
use OCP\ICacheFactory;
use OCP\Lock\LockedException;

/**
 * The pages that may link to a page: those whose text holds the page's name. The pages come
 * from one file cache query as the search's, and what was read is cached per user, file id and
 * etag. Nothing here parses Markdown: the browser renders each candidate as the view does and
 * keeps those with a link to the page (src/backlinks.js), so the rules of links and wikilinks
 * live in one place.
 *
 * @psalm-type Candidate = array{path: string, content: string}
 */
class BacklinkService {
	/** Candidates returned at most. */
	public const MAX_RESULTS = 200;
	/** Bytes of a page read (as the search). */
	public const READ_LIMIT = SearchService::READ_LIMIT;
	/** Bytes of content in one answer at most. */
	public const MAX_ANSWER_BYTES = 4 * 1024 * 1024;
	/** Pages up to this size are kept in the cache with their text (as the search). */
	private const CACHE_TEXT_LIMIT = 64 * 1024;
	private const TIME_LIMIT_SECONDS = 3.0;
	/** Pages considered at most (as the search). */
	private const MAX_CANDIDATES = 20000;

	private ICache $cache;

	public function __construct(ICacheFactory $cacheFactory) {
		$this->cache = $cacheFactory->createLocal('moondot-links');
	}

	/**
	 * The pages other than $path whose text names it, in path order, with their text.
	 * `truncated` when not every page was looked at or not every candidate is returned.
	 *
	 * @param string $path the page's wiki path
	 * @return array{pages: list<Candidate>, truncated: bool}
	 */
	public function candidates(Wiki $wiki, string $uid, string $path): array {
		$name = Paths::name($path);
		$stem = preg_replace('/\.(?:md|markdown)$/i', '', $name) ?? $name;
		$started = microtime(true);

		$pages = [];
		$truncated = false;
		foreach ($wiki->root()->searchByMime('text/markdown') as $node) {
			if (count($pages) >= self::MAX_CANDIDATES) {
				$truncated = true;
				break;
			}
			$nodePath = $wiki->pathOf($node);
			if ($nodePath !== null && $nodePath !== $path && $node instanceof File && Paths::isPage($node->getName())) {
				$pages[$nodePath] = $node;
			}
		}
		ksort($pages, SORT_STRING);

		$found = [];
		$bytes = 0;
		foreach ($pages as $nodePath => $file) {
			if (microtime(true) - $started > self::TIME_LIMIT_SECONDS) {
				$truncated = true;
				break;
			}
			try {
				$text = $this->read($file, $uid);
			} catch (NotFoundException|InvalidPathException) {
				continue; // gone meanwhile
			}
			if ($text === null || !self::mentions($text, $stem)) {
				continue;
			}
			if (count($found) >= self::MAX_RESULTS || $bytes + strlen($text) > self::MAX_ANSWER_BYTES) {
				$truncated = true;
				break;
			}
			$bytes += strlen($text);
			$found[] = ['path' => (string)$nodePath, 'content' => $text];
		}
		return ['pages' => $found, 'truncated' => $truncated];
	}

	/**
	 * Whether a text holds a name, case ignored, also percent-encoded (`Plan%20A`) or with HTML
	 * character references (`Plan&#32;A`) as links may write it: every link to a page holds its
	 * name without the extension, so a text without it links not to the page.
	 */
	public static function mentions(string $text, string $stem): bool {
		if ($stem === '') {
			return false;
		}
		if (mb_stripos($text, $stem) !== false) {
			return true;
		}
		if (str_contains($text, '%') && mb_stripos(mb_scrub(rawurldecode($text), 'UTF-8'), $stem) !== false) {
			return true;
		}
		return str_contains($text, '&') && mb_stripos(html_entity_decode($text, ENT_QUOTES | ENT_HTML5, 'UTF-8'), $stem) !== false;
	}

	/**
	 * A page's text up to READ_LIMIT, from the cache when its etag is known; null when it
	 * cannot be read.
	 */
	private function read(File $file, string $uid): ?string {
		if (!$file->isReadable()) {
			return null;
		}
		// Per user: what one may read is never answered from another's entry.
		$key = md5($uid) . '-' . $file->getId() . '-' . $file->getEtag();
		$cached = $this->cache->get($key);
		if (is_string($cached)) {
			return $cached;
		}
		try {
			$handle = $file->fopen('r');
			if ($handle === false) {
				return null;
			}
			$text = stream_get_contents($handle, self::READ_LIMIT);
			fclose($handle);
		} catch (NotPermittedException|GenericFileException|LockedException) {
			return null;
		}
		if ($text === false) {
			return null;
		}
		$text = mb_scrub($text, 'UTF-8');
		if (strlen($text) <= self::CACHE_TEXT_LIMIT) {
			$this->cache->set($key, $text, 3600);
		}
		return $text;
	}
}
