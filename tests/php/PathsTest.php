<?php

declare(strict_types=1);

// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace OCA\Moondot\Tests;

use OCA\Moondot\Service\Paths;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

class PathsTest extends TestCase {
	/** @return array<string, array{string, bool}> */
	public static function paths(): array {
		return [
			'root' => ['', true],
			'page' => ['Home.md', true],
			'nested' => ['Notes/Recipes.md', true],
			'dots inside a name' => ['v1..2.md', true],
			'hidden' => ['.obsidian/types.json', true],
			'spaces' => ['A folder/ a page .md', true],
			'parent' => ['../Other', false],
			'parent inside' => ['Notes/../../x', false],
			'parent at the end' => ['Notes/..', false],
			'current' => ['./Home.md', false],
			'leading slash' => ['/Home.md', false],
			'trailing slash' => ['Notes/', false],
			'double slash' => ['Notes//Home.md', false],
			'backslash' => ['Notes\\..\\x', false],
			'nul' => ["Home.md\0.txt", false],
			'newline' => ["Ho\nme.md", false],
			'long segment' => [str_repeat('a', 256), false],
		];
	}

	#[DataProvider('paths')]
	public function testIsValid(string $path, bool $valid): void {
		$this->assertSame($valid, Paths::isValid($path));
	}

	public function testParts(): void {
		$this->assertSame('Notes', Paths::parent('Notes/Recipes.md'));
		$this->assertSame('', Paths::parent('Home.md'));
		$this->assertSame('Recipes.md', Paths::name('Notes/Recipes.md'));
		$this->assertSame('Notes/x.md', Paths::join('Notes', 'x.md'));
		$this->assertSame('x.md', Paths::join('', 'x.md'));
		$this->assertSame('md', Paths::extension('A.MD'));
		$this->assertSame('', Paths::extension('.hidden'));
		$this->assertSame('', Paths::extension('README'));
	}

	public function testPagesAndKinds(): void {
		$this->assertTrue(Paths::isPage('a.md'));
		$this->assertTrue(Paths::isPage('a.Markdown'));
		$this->assertFalse(Paths::isPage('a.txt'));
		$this->assertSame('markdown', Paths::kind('a.md'));
		$this->assertSame('image', Paths::kind('a.SVG'));
		$this->assertSame('pdf', Paths::kind('a.pdf'));
		$this->assertSame('text', Paths::kind('a.csv'));
		$this->assertSame('code', Paths::kind('a.yaml'));
		$this->assertSame('archive', Paths::kind('a.zip'));
		$this->assertSame('file', Paths::kind('a.docx'));
	}

	public function testIsWithin(): void {
		$this->assertTrue(Paths::isWithin('Notes/a.md', 'Notes'));
		$this->assertTrue(Paths::isWithin('Notes', 'Notes'));
		$this->assertFalse(Paths::isWithin('Notes2/a.md', 'Notes'));
		$this->assertTrue(Paths::isWithin('anything', ''));
	}
}
