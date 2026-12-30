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
		return $this->l->t('Wiki pages');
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
		$results = $this->search->search($wiki, $user->getUID(), $query->getTerm())['results'];
		$offset = max(0, (int)$query->getCursor());
		$page = array_slice($results, $offset, $query->getLimit());
		$app = $this->urls->linkToRoute(Application::APP_ID . '.page.index');
		$icon = $this->urls->imagePath(Application::APP_ID, 'app-dark.svg');
		$entries = array_map(function (array $result) use ($app, $icon): SearchResultEntry {
			$folder = dirname($result['path']);
			$subline = match (true) {
				$result['snippet'] !== null => $result['snippet']['before'] . $result['snippet']['match'] . $result['snippet']['after'],
				$result['tags'] !== [] => '#' . implode(' #', $result['tags']),
				default => $folder === '.' ? '' : $folder,
			};
			$url = $app . 'p/' . implode('/', array_map('rawurlencode', explode('/', $result['path'])));
			return new SearchResultEntry('', preg_replace('/\.(md|markdown)$/i', '', $result['name']) ?? $result['name'], trim($subline), $this->urls->getAbsoluteURL($url), $icon);
		}, $page);
		return count($results) > $offset + count($page)
			? SearchResult::paginated($this->getName(), $entries, $offset + count($page))
			: SearchResult::complete($this->getName(), $entries);
	}
}
