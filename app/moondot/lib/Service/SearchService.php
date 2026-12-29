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
 * Searches the wiki's pages: names, then tags and aliases (from the frontmatter), then
 * contents; "#tag" searches the tags alone. The pages come from one file cache query, a
 * page's content is read only while results are missing and only up to READ_LIMIT bytes,
 * and what was read is cached per file id and etag.
 *
 * @psalm-type Result = array{path: string, name: string, match: 'name'|'tag'|'alias'|'content', snippet: array{before: string, match: string, after: string}|null, tags: list<string>}
 */
class SearchService {
	public const MAX_RESULTS = 100;
	/** Bytes of a page read for the search. */
	public const READ_LIMIT = 1024 * 1024;
	/** Pages up to this size are kept in the cache with their text. */
	private const CACHE_TEXT_LIMIT = 64 * 1024;
	/** Characters of context before and after a content match (Markdown Wiki: 80, 180 in all). */
	private const CONTEXT_BEFORE = 80;
	private const SNIPPET_LENGTH = 180;
	private const TIME_LIMIT_SECONDS = 2.0;
	/** Pages considered at most (a wiki larger than this is searched in its first ones). */
	private const MAX_CANDIDATES = 20000;
	/** Tags returned with a result. */
	private const MAX_RESULT_TAGS = 20;

	private ICache $cache;

	public function __construct(ICacheFactory $cacheFactory) {
		$this->cache = $cacheFactory->createLocal('moondot-search');
	}

	/**
	 * @return array{results: list<Result>, truncated: bool}
	 */
	public function search(Wiki $wiki, string $uid, string $query): array {
		$query = trim($query);
		$tagOnly = str_starts_with($query, '#');
		$needle = $tagOnly ? ltrim($query, '#') : $query;
		if ($needle === '') {
			return ['results' => [], 'truncated' => false];
		}
		$started = microtime(true);

		$pages = [];
		$truncated = false;
		foreach ($wiki->root()->searchByMime('text/markdown') as $node) {
			if (count($pages) >= self::MAX_CANDIDATES) {
				$truncated = true;
				break;
			}
			$path = $wiki->pathOf($node);
			if ($path !== null && $node instanceof File && Paths::isPage($node->getName())) {
				$pages[$path] = $node;
			}
		}
		ksort($pages, SORT_NATURAL | SORT_FLAG_CASE);

		$byName = [];
		$byMeta = [];
		$byContent = [];
		foreach ($pages as $path => $file) {
			if (count($byName) + count($byMeta) + count($byContent) >= self::MAX_RESULTS) {
				$truncated = true;
				break;
			}
			if (microtime(true) - $started > self::TIME_LIMIT_SECONDS) {
				$truncated = true;
				break;
			}
			$name = $file->getName();
			try {
				$data = $this->read($file, $uid);
			} catch (NotFoundException|InvalidPathException) {
				continue; // gone meanwhile
			}
			if (!$tagOnly && mb_stripos($name, $needle) !== false) {
				$byName[] = self::result($path, $name, 'name', null, $data['tags'] ?? []);
				continue;
			}
			if ($data === null) {
				continue;
			}
			$tag = self::findIn($data['tags'], $needle, $tagOnly);
			if ($tag) {
				$byMeta[] = self::result($path, $name, 'tag', null, $data['tags']);
				continue;
			}
			if ($tagOnly) {
				continue;
			}
			if (self::findIn($data['aliases'], $needle, false)) {
				$byMeta[] = self::result($path, $name, 'alias', null, $data['tags']);
				continue;
			}
			$snippet = self::snippet($data['text'], $needle);
			if ($snippet !== null) {
				$byContent[] = self::result($path, $name, 'content', $snippet, $data['tags']);
			}
		}
		$results = array_slice(array_merge($byName, $byMeta, $byContent), 0, self::MAX_RESULTS);
		return ['results' => $results, 'truncated' => $truncated];
	}

	/**
	 * The text around the first match: before, match, after (so the browser can highlight it
	 * without HTML from here), with "…" where the page goes on.
	 *
	 * @return array{before: string, match: string, after: string}|null
	 */
	public static function snippet(string $text, string $needle): ?array {
		$position = mb_stripos($text, $needle);
		if ($position === false) {
			return null;
		}
		$length = mb_strlen($needle);
		$start = max(0, $position - self::CONTEXT_BEFORE);
		$end = min(mb_strlen($text), $start + max(self::SNIPPET_LENGTH, $position - $start + $length));
		return [
			'before' => ($start > 0 ? '…' : '') . mb_substr($text, $start, $position - $start),
			'match' => mb_substr($text, $position, $length),
			'after' => mb_substr($text, $position + $length, $end - $position - $length) . ($end < mb_strlen($text) ? '…' : ''),
		];
	}

	/**
	 * A page's tags, aliases and text (up to READ_LIMIT), from the cache when its etag is known.
	 *
	 * @return array{tags: list<string>, aliases: list<string>, text: string}|null null when unreadable
	 */
	private function read(File $file, string $uid): ?array {
		if (!$file->isReadable()) {
			return null;
		}
		// Per user too: what one may read is never answered from another's entry.
		$key = md5($uid) . '-' . $file->getId() . '-' . $file->getEtag();
		$cached = $this->cache->get($key);
		if (is_array($cached) && isset($cached['tags'], $cached['aliases'], $cached['text'])) {
			/** @var array{tags: list<string>, aliases: list<string>, text: string} */
			return $cached;
		}
		try {
			$handle = $file->fopen('r');
			if ($handle === false) {
				return null;
			}
			$text = stream_get_contents($handle, self::READ_LIMIT);
			fclose($handle);
		} catch (NotPermittedException|NotFoundException|GenericFileException|LockedException) {
			return null;
		}
		if ($text === false) {
			return null;
		}
		$text = mb_scrub($text, 'UTF-8');
		$meta = FrontmatterReader::read($text);
		$data = ['tags' => $meta['tags'], 'aliases' => $meta['aliases'], 'text' => $text];
		if (strlen($text) <= self::CACHE_TEXT_LIMIT) {
			$this->cache->set($key, $data, 3600);
		}
		return $data;
	}

	/** @param list<string> $values */
	private static function findIn(array $values, string $needle, bool $exact): bool {
		foreach ($values as $value) {
			if ($exact ? mb_strtolower($value) === mb_strtolower($needle) || str_starts_with(mb_strtolower($value), mb_strtolower($needle) . '/')
				: mb_stripos($value, $needle) !== false) {
				return true;
			}
		}
		return false;
	}

	/**
	 * @param 'name'|'tag'|'alias'|'content' $match
	 * @param array{before: string, match: string, after: string}|null $snippet
	 * @param list<string> $tags
	 * @return Result
	 */
	private static function result(string $path, string $name, string $match, ?array $snippet, array $tags): array {
		return ['path' => $path, 'name' => $name, 'match' => $match, 'snippet' => $snippet, 'tags' => array_slice($tags, 0, self::MAX_RESULT_TAGS)];
	}
}
