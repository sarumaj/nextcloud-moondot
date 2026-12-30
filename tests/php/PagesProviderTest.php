<?php

declare(strict_types=1);

// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace OCA\Moondot\Tests;

use OCA\Moondot\Exception\WikiException;
use OCA\Moondot\Search\PagesProvider;
use OCA\Moondot\Service\SearchService;
use OCA\Moondot\Service\Wiki;
use OCA\Moondot\Service\WikiRoots;
use OCP\Files\Folder;
use OCP\ICache;
use OCP\ICacheFactory;
use OCP\IURLGenerator;
use OCP\IUser;
use OCP\Search\ISearchQuery;

/** The unified search's provider over the app's search, with an in-memory wiki. */
class PagesProviderTest extends FilesTestCase {
	private const W = self::HOME . '/Wiki';

	protected function setUp(): void {
		parent::setUp();
		$this->addFile(self::W . '/Garden.md', "# Garden\n");
		$this->addFile(self::W . '/Notes/Plan.md', "---\ntags: [garden, planning]\n---\n# Plan\n");
		$this->addFile(self::W . '/Notes/My recipes.md', "Pancakes need flour from the garden shop.\n");
	}

	private function provider(?WikiException $error = null): PagesProvider {
		$roots = $this->createStub(WikiRoots::class);
		if ($error !== null) {
			$roots->method('open')->willThrowException($error);
		} else {
			$root = $this->node(self::W);
			$this->assertInstanceOf(Folder::class, $root);
			$roots->method('open')->willReturn(new Wiki($root, $this->l10n()));
		}
		$cache = $this->createStub(ICache::class);
		$factory = $this->createStub(ICacheFactory::class);
		$factory->method('createLocal')->willReturn($cache);
		$urls = $this->createStub(IURLGenerator::class);
		$urls->method('linkToRoute')->willReturn('/index.php/apps/moondot/');
		$urls->method('imagePath')->willReturn('/apps/moondot/img/app-dark.svg');
		$urls->method('getAbsoluteURL')->willReturnCallback(static fn (string $url) => 'https://cloud.example' . $url);
		return new PagesProvider($roots, new SearchService($factory), $this->l10n(), $urls);
	}

	private function query(string $term, int $limit = 5, ?int $cursor = null): ISearchQuery {
		$query = $this->createStub(ISearchQuery::class);
		$query->method('getTerm')->willReturn($term);
		$query->method('getLimit')->willReturn($limit);
		$query->method('getCursor')->willReturn($cursor);
		return $query;
	}

	private function user(): IUser {
		$user = $this->createStub(IUser::class);
		$user->method('getUID')->willReturn(self::USER);
		return $user;
	}

	public function testResultsOpenThePageInTheApp(): void {
		$result = $this->provider()->search($this->user(), $this->query('garden'))->jsonSerialize();
		$this->assertSame('Wiki pages', $result['name']);
		$this->assertFalse($result['isPaginated']);
		$entries = array_map(static fn ($entry) => $entry->jsonSerialize(), $result['entries']);
		$this->assertSame(['Garden', 'Plan', 'My recipes'], array_column($entries, 'title'));
		$this->assertSame('https://cloud.example/index.php/apps/moondot/p/Notes/My%20recipes.md', $entries[2]['resourceUrl']);
		// The subline: the content around the match, the tags, else the folder.
		$this->assertSame('#garden #planning', $entries[1]['subline']);
		$this->assertStringContainsString('garden shop', $entries[2]['subline']);
	}

	public function testPages(): void {
		$first = $this->provider()->search($this->user(), $this->query('garden', 2))->jsonSerialize();
		$this->assertTrue($first['isPaginated']);
		$this->assertSame(2, $first['cursor']);
		$second = $this->provider()->search($this->user(), $this->query('garden', 2, 2))->jsonSerialize();
		$this->assertFalse($second['isPaginated']);
		$this->assertCount(1, $second['entries']);
	}

	public function testNothingWithoutAWikiRoot(): void {
		$result = $this->provider(WikiException::unconfigured('none'))->search($this->user(), $this->query('garden'))->jsonSerialize();
		$this->assertSame([], $result['entries']);
	}

	public function testOrder(): void {
		$this->assertSame(-1, $this->provider()->getOrder('moondot.page.index', []));
		$this->assertSame(25, $this->provider()->getOrder('files.view.index', []));
	}
}
