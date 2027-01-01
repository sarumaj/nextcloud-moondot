<?php

declare(strict_types=1);

// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace OCA\Moondot\Tests;

use OCA\Moondot\Exception\WikiException;
use OCA\Moondot\Service\Wiki;
use OCP\Files\File;
use OCP\Files\Folder;
use PHPUnit\Framework\Attributes\DataProvider;

/** The path sandbox. */
class WikiTest extends FilesTestCase {
	private function wiki(): Wiki {
		$this->addFile(self::HOME . '/Wiki/Home.md', '# Home');
		$this->addFile(self::HOME . '/Wiki/Notes/Recipes.md', '# Recipes');
		$this->addFile(self::HOME . '/Secret.md', 'outside');
		$root = $this->node(self::HOME . '/Wiki');
		$this->assertInstanceOf(Folder::class, $root);
		return new Wiki($root, $this->l10n());
	}

	public function testResolvesInside(): void {
		$wiki = $this->wiki();
		$this->assertSame(self::HOME . '/Wiki', $wiki->resolve('')->getPath());
		$this->assertSame(self::HOME . '/Wiki/Notes/Recipes.md', $wiki->resolve('Notes/Recipes.md')->getPath());
		$this->assertInstanceOf(File::class, $wiki->page('Home.md'));
		$this->assertInstanceOf(Folder::class, $wiki->folder('Notes'));
	}

	/** @return array<string, array{string, string}> */
	public static function refused(): array {
		return [
			'parent' => ['../Secret.md', 'invalid'],
			'parent inside' => ['Notes/../../Secret.md', 'invalid'],
			'absolute' => ['/alice/files/Secret.md', 'invalid'],
			'backslash' => ['..\\Secret.md', 'invalid'],
			'missing' => ['Nope.md', 'not_found'],
		];
	}

	#[DataProvider('refused')]
	public function testRefuses(string $path, string $reason): void {
		$wiki = $this->wiki();
		try {
			$wiki->resolve($path);
			$this->fail('resolved ' . $path);
		} catch (WikiException $e) {
			$this->assertSame($reason, $e->getReason());
		}
	}

	public function testRefusesANodeWhosePathIsOutside(): void {
		// A mount whose node reports a path outside the root (e.g. moved meanwhile).
		$this->addFile(self::HOME . '/Secret.md', 'outside');
		$outside = $this->node(self::HOME . '/Secret.md');
		$root = $this->createStub(Folder::class);
		$root->method('getPath')->willReturn(self::HOME . '/Wiki');
		$root->method('get')->willReturn($outside);
		$wiki = new Wiki($root, $this->l10n());
		$this->expectExceptionObject(WikiException::forbidden('This is outside the Moondot folder.'));
		$wiki->resolve('Mounted.md');
	}

	public function testPathOf(): void {
		$wiki = $this->wiki();
		$this->assertSame('', $wiki->pathOf($this->node(self::HOME . '/Wiki')));
		$this->assertSame('Notes/Recipes.md', $wiki->pathOf($this->node(self::HOME . '/Wiki/Notes/Recipes.md')));
		$this->assertNull($wiki->pathOf($this->node(self::HOME . '/Secret.md')));
		$this->addFile(self::HOME . '/Wiki2/x.md');
		$this->assertNull($wiki->pathOf($this->node(self::HOME . '/Wiki2/x.md')), 'a sibling with the root\'s name as prefix');
	}

	public function testPageMustBeMarkdown(): void {
		$wiki = $this->wiki();
		$this->addFile(self::HOME . '/Wiki/a.txt');
		$this->expectException(WikiException::class);
		$wiki->page('a.txt');
	}
}
