<?php

declare(strict_types=1);

// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace OCA\Moondot\Tests;

use OCA\Moondot\Service\FrontmatterReader;
use PHPUnit\Framework\TestCase;

class FrontmatterReaderTest extends TestCase {
	public function testObsidiansBlockLists(): void {
		$page = "---\ntags:\n  - garden\n  - planning\naliases:\n  - Garden plan\nstatus: draft\n---\n# Plan\n";
		$meta = FrontmatterReader::read($page);
		$this->assertSame(['garden', 'planning'], $meta['tags']);
		$this->assertSame(['Garden plan'], $meta['aliases']);
		$this->assertSame("# Plan\n", substr($page, $meta['bodyOffset']));
	}

	public function testFlowListsStringsAndQuotes(): void {
		$meta = FrontmatterReader::read("---\ntags: [food, \"family, big\", '#x']\nalias: One, Two\n---\n");
		$this->assertSame(['food', 'family, big', 'x'], $meta['tags']);
		$this->assertSame(['One', 'Two'], $meta['aliases']);
		$this->assertSame(['a', 'b', 'c'], FrontmatterReader::read("---\ntag: a b,c # comment\n---\n")['tags']);
	}

	public function testUnindentedBlockListAndCrlf(): void {
		$meta = FrontmatterReader::read("---\r\ntags:\r\n- one\r\n- two\r\nother: x\r\n---\r\nbody");
		$this->assertSame(['one', 'two'], $meta['tags']);
	}

	public function testNoFrontmatter(): void {
		$this->assertSame(['tags' => [], 'aliases' => [], 'bodyOffset' => 0], FrontmatterReader::read("# Title\n---\ntags: [x]\n---\n"));
		$this->assertSame(0, FrontmatterReader::read("---\ntags: [x]\nnever closed\n")['bodyOffset']);
		$this->assertSame([], FrontmatterReader::read("---\ntags: [x]\nnever closed\n")['tags']);
	}

	public function testEmptyAndDotsClose(): void {
		$this->assertSame(8, FrontmatterReader::read("---\n---\nbody")['bodyOffset']);
		$this->assertSame(['x'], FrontmatterReader::read("---\ntags: x\n...\nbody")['tags']);
	}

	public function testCommentsOnlyOutsideQuotes(): void {
		$meta = FrontmatterReader::read("---\ntags: \"food\" # comment\naliases: [\"Project #1\", Other] # c\n---\n");
		$this->assertSame(['food'], $meta['tags']);
		$this->assertSame(['Project #1', 'Other'], $meta['aliases']);
		$this->assertSame(['Item #2'], FrontmatterReader::read("---\naliases:\n  - 'Item #2' # c\n---\n")['aliases']);
	}

	public function testBlockScalarsAreNotLists(): void {
		$meta = FrontmatterReader::read("---\naliases: |\n  - not a list\n  text\ntags: [x]\n---\n");
		$this->assertSame([], $meta['aliases']);
		$this->assertSame(['x'], $meta['tags']);
	}

	public function testBounds(): void {
		$many = implode(', ', array_map(static fn (int $i) => "t$i", range(1, 2000)));
		$this->assertCount(500, FrontmatterReader::read("---\ntags: [$many, t1, t1]\n---\n")['tags']);
		$this->assertSame([], FrontmatterReader::read("---\ntags: [" . str_repeat('a', 300) . "]\n---\n")['tags']);
	}

	public function testOtherKeysAreIgnored(): void {
		$meta = FrontmatterReader::read("---\nmytags: [no]\nnested:\n  tags: [no]\n---\n");
		$this->assertSame([], $meta['tags']);
	}
}
