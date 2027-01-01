<?php

declare(strict_types=1);

// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace OCA\Moondot\Search;

use OCA\Moondot\AppInfo\Application;
use OCA\Moondot\Exception\WikiException;
use OCA\Moondot\Service\SearchService;
use OCA\Moondot\Service\WikiRoots;
use OCP\IL10N;
use OCP\IURLGenerator;
use OCP\IUser;
use OCP\Search\IProvider;
use OCP\Search\ISearchQuery;
use OCP\Search\SearchResult;
use OCP\Search\SearchResultEntry;

/**
 * The wiki's pages in Nextcloud's unified search (the header's search): the app's own search
 * (names, then tags and aliases, then contents) over the user's wiki root; a result opens the
 * page in the app. Nothing when the user has chosen no wiki root or it is gone.
 */
class PagesProvider implements IProvider {
	public function __construct(
		private WikiRoots $roots,
		private SearchService $search,
		private IL10N $l,
		private IURLGenerator $urls,
	) {
	}

	public function getId(): string {
		return Application::APP_ID;
	}

	public function getName(): string {
		return $this->l->t('Moondot pages');
	}

	public function getOrder(string $route, array $routeParameters): int {
		// First inside the app, after Files elsewhere.
		return str_starts_with($route, Application::APP_ID . '.') ? -1 : 25;
	}

	public function search(IUser $user, ISearchQuery $query): SearchResult {
		try {
			$wiki = $this->roots->open($user->getUID());
		} catch (WikiException) {
			return SearchResult::complete($this->getName(), []);
		}
		$limit = $query->getLimit();
		if ($limit <= 0) {
			return SearchResult::complete($this->getName(), []);
		}
		$results = $this->search->search($wiki, $user->getUID(), $query->getTerm())['results'];
		// The cursor names the last result shown (its rank and path), not an offset: the next
		// page goes on after it in the same order, even when the results changed meanwhile.
		$cursor = $query->getCursor();
		if (is_string($cursor) && preg_match('/^([0-2]):(.+)$/s', $cursor, $last) === 1) {
			$results = array_values(array_filter($results, static fn (array $r) => self::after($r, (int)$last[1], $last[2])));
		}
		$page = array_slice($results, 0, $limit);
		$app = $this->urls->linkToRoute(Application::APP_ID . '.page.index');
		$icon = $this->urls->imagePath(Application::APP_ID, 'app-dark.svg');
		$entries = array_map(function (array $result) use ($app, $icon): SearchResultEntry {
			$folder = dirname($result['path']);
			$subline = match (true) {
				$result['snippet'] !== null => self::plain($result['snippet']['before'] . $result['snippet']['match'] . $result['snippet']['after']),
				$result['tags'] !== [] => '#' . implode(' #', $result['tags']),
				default => $folder === '.' ? '' : $folder,
			};
			$url = $app . 'p/' . implode('/', array_map('rawurlencode', explode('/', $result['path'])));
			return new SearchResultEntry('', preg_replace('/\.(md|markdown)$/i', '', $result['name']) ?? $result['name'], trim($subline), $this->urls->getAbsoluteURL($url), $icon);
		}, $page);
		if (count($results) <= count($page)) {
			return SearchResult::complete($this->getName(), $entries);
		}
		$end = $page[count($page) - 1];
		return SearchResult::paginated($this->getName(), $entries, self::rank($end) . ':' . $end['path']);
	}

	/** Names first, then tags and aliases, then contents: SearchService's order. */
	private static function rank(array $result): int {
		return match ($result['match']) {
			'name' => 0,
			'tag', 'alias' => 1,
			default => 2,
		};
	}

	/** Whether a result comes after the one of this rank and path (paths in natural order). */
	private static function after(array $result, int $rank, string $path): bool {
		$own = self::rank($result);
		return $own > $rank || ($own === $rank && strnatcasecmp($result['path'], $path) > 0);
	}

	/**
	 * Markdown as one line of text for a result's subline: links and images as their text,
	 * without heading marks, emphasis, code marks, list and task markers or quotes.
	 */
	public static function plain(string $markdown): string {
		$text = preg_replace([
			// [text](url) and ![alt](src), a destination with one level of parentheses
			'/!?\[([^\]]*)\]\((?:[^()\s]|\([^()\s]*\))*(?:\s+"[^"]*")?\)/u',
			// heading marks, quotes, list and task markers at a line's start
			'/^\s{0,3}(?:#{1,6}\s+|>\s?|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+)/mu',
			// paired emphasis and strikethrough (an underscore only outside words)
			'/(\*\*|~~)(?=\S)(.+?)(?<=\S)\1/u',
			'/(?<!\w)__(?=\S)(.+?)(?<=\S)__(?!\w)/u',
			'/(?<![\w*])\*(?=[^\s*])(.+?)(?<=[^\s*])\*(?![\w*])/u',
			'/(?<!\w)_(?=[^\s_])(.+?)(?<=[^\s_])_(?!\w)/u',
			'/`+/u',
			'/\s+/u',
		], ['$1', '', '$2', '$1', '$1', '$1', '', ' '], $markdown);
		return trim($text ?? $markdown);
	}
}
