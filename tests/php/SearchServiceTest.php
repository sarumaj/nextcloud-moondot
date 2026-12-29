<?php

declare(strict_types=1);

// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace OCA\Moondot\Tests;

use OCA\Moondot\Service\SearchService;
use OCA\Moondot\Service\Wiki;
use OCP\Files\Folder;
use OCP\ICache;
use OCP\ICacheFactory;

class SearchServiceTest extends FilesTestCase {
	private const W = self::HOME . '/Wiki';
	/** @var array<string, mixed> */
	private array $cached = [];

	private function search(string $query): array {
		$cache = $this->createStub(ICache::class);
		$cache->method('get')->willReturnCallback(fn (string $key) => $this->cached[$key] ?? null);
		$cache->method('set')->willReturnCallback(function (string $key, $value) {
			$this->cached[$key] = $value;
			return true;
		});
		$factory = $this->createStub(ICacheFactory::class);
		$factory->method('createLocal')->willReturn($cache);
		$root = $this->node(self::W);
		$this->assertInstanceOf(Folder::class, $root);
		return (new SearchService($factory))->search(new Wiki($root, $this->l10n()), self::USER, $query);
	}

	protected function setUp(): void {
		parent::setUp();
		$this->addFile(self::W . '/Garden.md', "# Garden\n");
		$this->addFile(self::W . '/Notes/Plan.md', "---\ntags: [garden/veg, planning]\naliases: [Sowing]\n---\n# Plan\nSow tomatoes.\n");
		$this->addFile(self::W . '/Notes/Recipes.md', "Pancakes need flour from the garden shop.\n");
		$this->addFile(self::W . '/Notes/notes.txt', 'garden');
		$this->addFile(self::HOME . '/Outside.md', 'garden');
	}

	public function testNamesThenTagsThenContents(): void {
		$result = $this->search('GARDEN');
		$this->assertSame(['Garden.md', 'Notes/Plan.md', 'Notes/Recipes.md'], array_column($result['results'], 'path'));
		$this->assertSame(['name', 'tag', 'content'], array_column($result['results'], 'match'));
		$this->assertFalse($result['truncated']);
		$this->assertSame(['garden/veg', 'planning'], $result['results'][1]['tags']);
	}

	public function testHashSearchesTagsOnlyAndNestedTags(): void {
		$this->assertSame(['Notes/Plan.md'], array_column($this->search('#garden')['results'], 'path'));
		$this->assertSame(['Notes/Plan.md'], array_column($this->search('#Garden/Veg')['results'], 'path'));
		$this->assertSame([], $this->search('#gard')['results']);
		$this->assertSame([], $this->search('#')['results']);
		$this->assertSame([], $this->search('##')['results']);
	}

	public function testAliases(): void {
		$this->assertSame('alias', $this->search('sowing')['results'][0]['match']);
	}

	public function testSnippet(): void {
		$result = $this->search('flour');
		$this->assertSame(['before' => 'Pancakes need ', 'match' => 'flour', 'after' => " from the garden shop.\n"], $result['results'][0]['snippet']);
		$long = str_repeat('a', 100) . 'needle' . str_repeat('b', 300);
		$snippet = SearchService::snippet($long, 'NEEDLE');
		$this->assertSame('…' . str_repeat('a', 80), $snippet['before']);
		$this->assertSame('needle', $snippet['match']);
		$this->assertStringEndsWith('…', $snippet['after']);
		$this->assertSame(180, mb_strlen($snippet['before'] . $snippet['match'] . $snippet['after']) - 2);
		$this->assertNull(SearchService::snippet('abc', 'x'));
	}

	public function testCapsTheResults(): void {
		for ($i = 0; $i < 120; $i++) {
			$this->addFile(self::W . "/Many/match $i.md");
		}
		$result = $this->search('match');
		$this->assertCount(SearchService::MAX_RESULTS, $result['results']);
		$this->assertTrue($result['truncated']);
	}

	public function testCachesByEtag(): void {
		$this->search('tomatoes');
		$this->assertNotEmpty($this->cached);
		$this->files[self::W . '/Notes/Plan.md']['content'] = 'changed';
		// Same etag: the cached text answers (as Nextcloud's etag would have changed on a write).
		$this->assertCount(1, $this->search('tomatoes')['results']);
		$this->files[self::W . '/Notes/Plan.md']['etag'] = 'new';
		$this->assertCount(0, $this->search('tomatoes')['results']);
	}

	public function testEmptyQuery(): void {
		$this->assertSame(['results' => [], 'truncated' => false], $this->search('  '));
	}
}
