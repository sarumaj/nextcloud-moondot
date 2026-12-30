<?php

declare(strict_types=1);

// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace OCA\Moondot\Tests;

use OCA\Moondot\Service\BacklinkService;
use OCA\Moondot\Service\Wiki;
use OCP\Files\Folder;
use OCP\ICache;
use OCP\ICacheFactory;

class BacklinkServiceTest extends FilesTestCase {
	private const W = self::HOME . '/Wiki';
	/** @var array<string, mixed> */
	private array $cached = [];

	private function candidates(string $path): array {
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
		return (new BacklinkService($factory))->candidates(new Wiki($root, $this->l10n()), self::USER, $path);
	}

	public function testMentions(): void {
		$this->assertTrue(BacklinkService::mentions('see [[plan]]', 'Plan'));
		$this->assertTrue(BacklinkService::mentions('[x](Plan%20A.md)', 'Plan A'));
		$this->assertTrue(BacklinkService::mentions('[x](Plan&#32;A.md)', 'Plan A'));
		$this->assertTrue(BacklinkService::mentions('[[Żółw]]', 'żółw'));
		$this->assertFalse(BacklinkService::mentions('[[Plans]]', 'Planet'));
		$this->assertFalse(BacklinkService::mentions('anything', ''));
		$this->assertFalse(BacklinkService::mentions('100% sure & done', 'Plan'));
	}

	public function testCandidatesInPathOrderWithoutThePageItself(): void {
		$this->addFile(self::W . '/Notes/Plan.md', "[[Plan]] links itself\n");
		$this->addFile(self::W . '/Home.md', "[[Plan]] [[Other]]\n");
		$this->addFile(self::W . '/A/Deep.md', "[plan](../Notes/Plan.md) [z](Zoo.md)\n");
		$this->addFile(self::W . '/A/None.md', "[[Pla]]\n");
		$this->addFile(self::W . '/A/notes.txt', '[[Plan]]');
		$this->addFile(self::HOME . '/Outside.md', '[[Plan]]');
		$result = $this->candidates('Notes/Plan.md');
		$this->assertFalse($result['truncated']);
		$this->assertSame([
			['path' => 'A/Deep.md', 'content' => "[plan](../Notes/Plan.md) [z](Zoo.md)\n"],
			['path' => 'Home.md', 'content' => "[[Plan]] [[Other]]\n"],
		], $result['pages']);
	}

	public function testCachedPerEtag(): void {
		$this->addFile(self::W . '/Plan.md', '');
		$this->addFile(self::W . '/Home.md', 'nothing yet');
		$this->addFile(self::W . '/Big.md', str_repeat('x', 70 * 1024) . '[[Plan]]');
		$this->assertSame(['Big.md'], array_column($this->candidates('Plan.md')['pages'], 'path'));
		$this->assertCount(1, $this->cached, 'only small pages are kept');
		$this->files[self::W . '/Home.md']['content'] = '[[Plan]]';
		$this->assertSame(['Big.md'], array_column($this->candidates('Plan.md')['pages'], 'path'), 'same etag: the cached text');
		$this->files[self::W . '/Home.md']['etag'] = 'changed';
		$this->assertSame(['Big.md', 'Home.md'], array_column($this->candidates('Plan.md')['pages'], 'path'));
	}

	public function testBoundedAnswer(): void {
		$this->addFile(self::W . '/Plan.md', '');
		for ($i = 0; $i < BacklinkService::MAX_RESULTS + 5; $i++) {
			$this->addFile(self::W . sprintf('/P%03d.md', $i), '[[Plan]]');
		}
		$result = $this->candidates('Plan.md');
		$this->assertCount(BacklinkService::MAX_RESULTS, $result['pages']);
		$this->assertTrue($result['truncated']);
	}
}
