<?php

declare(strict_types=1);

// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace OCA\Moondot\Tests;

use OCA\Moondot\Exception\WikiException;
use OCA\Moondot\Service\Wiki;
use OCA\Moondot\Service\WikiService;
use OCP\Files\Folder;
use OCP\Files\IFilenameValidator;
use OCP\Files\InvalidPathException;
use OCP\Lock\ILockingProvider;
use OCP\Lock\LockedException;

class WikiServiceTest extends FilesTestCase {
	private const W = self::HOME . '/Wiki';
	private WikiService $service;
	/** @var array<string, true> the app's locks held (a fake ILockingProvider) */
	private array $locks = [];
	/** Runs while the save holds its lock: another request writing in between. */
	private ?\Closure $whileLocked = null;

	protected function setUp(): void {
		parent::setUp();
		$validator = $this->createStub(IFilenameValidator::class);
		$validator->method('validateFilename')->willReturnCallback(static function (string $name): void {
			if ($name === '.htaccess' || str_ends_with($name, ' ')) {
				throw new InvalidPathException('"' . $name . '" is not allowed.');
			}
		});
		$locking = $this->createStub(ILockingProvider::class);
		$locking->method('acquireLock')->willReturnCallback(function (string $key) {
			if (isset($this->locks[$key])) {
				throw new LockedException($key);
			}
			$this->locks[$key] = true;
			if ($this->whileLocked !== null) {
				($this->whileLocked)();
			}
		});
		$locking->method('releaseLock')->willReturnCallback(function (string $key) {
			unset($this->locks[$key]);
		});
		$this->service = new WikiService($validator, $locking, $this->l10n());
		$this->addFile(self::W . '/Home.md', "# Home\n");
		$this->addFile(self::W . '/page 10.md');
		$this->addFile(self::W . '/page 9.md');
		$this->addFile(self::W . '/notes.txt');
		$this->addFile(self::W . '/Notes/Recipes.md', 'r');
		$this->addFolder(self::W . '/Empty');
	}

	private function wiki(): Wiki {
		$root = $this->node(self::W);
		$this->assertInstanceOf(Folder::class, $root);
		return new Wiki($root, $this->l10n());
	}

	private function reason(callable $action): string {
		try {
			$action();
		} catch (WikiException $e) {
			return $e->getReason();
		}
		return 'none';
	}

	public function testListsFoldersFirstInNaturalOrder(): void {
		$names = array_column($this->service->listFolder($this->wiki(), '', false), 'name');
		$this->assertSame(['Empty', 'Notes', 'Home.md', 'page 9.md', 'page 10.md'], $names);
		$all = array_column($this->service->listFolder($this->wiki(), '', true), 'name');
		$this->assertContains('notes.txt', $all);
	}

	public function testEntry(): void {
		$entry = $this->service->listFolder($this->wiki(), 'Notes', false)[0];
		$this->assertSame('Notes/Recipes.md', $entry['path']);
		$this->assertSame('file', $entry['type']);
		$this->assertSame('markdown', $entry['kind']);
		$this->assertSame(['update' => true, 'create' => false, 'delete' => true], $entry['permissions']);
	}

	public function testListsEveryPage(): void {
		$this->assertSame(['Home.md', 'Notes/Recipes.md', 'page 10.md', 'page 9.md'], $this->service->listPages($this->wiki()));
	}

	public function testListsEveryImage(): void {
		$this->addFile(self::W . '/Notes/attachments/Bed.png');
		$this->addFile(self::W . '/logo.png');
		$this->assertSame(['Notes/attachments/Bed.png', 'logo.png'], $this->service->listImages($this->wiki()));
	}

	public function testReadsAndSavesWithTheEtag(): void {
		$page = $this->service->readPage($this->wiki(), 'Home.md');
		$this->assertSame("# Home\n", $page['content']);
		$saved = $this->service->savePage($this->wiki(), 'Home.md', '# New', $page['etag']);
		$this->assertNotSame($page['etag'], $saved['etag']);
		$this->assertSame('# New', $this->files[self::W . '/Home.md']['content']);
	}

	public function testSaveRefusesAnOldEtag(): void {
		$page = $this->service->readPage($this->wiki(), 'Home.md');
		$this->service->savePage($this->wiki(), 'Home.md', 'elsewhere', $page['etag']);
		try {
			$this->service->savePage($this->wiki(), 'Home.md', 'mine', $page['etag']);
			$this->fail('saved over a newer version');
		} catch (WikiException $e) {
			$this->assertSame('conflict', $e->getReason());
			$this->assertSame($this->files[self::W . '/Home.md']['etag'], $e->getData()['etag']);
		}
		$this->assertSame('elsewhere', $this->files[self::W . '/Home.md']['content']);
	}

	public function testSaveChecksTheEtagAgainUnderItsLock(): void {
		$page = $this->service->readPage($this->wiki(), 'Home.md');
		// Another save lands between this one's first look and its lock.
		$this->whileLocked = function () {
			$this->files[self::W . '/Home.md']['content'] = 'other';
			$this->files[self::W . '/Home.md']['etag'] = 'other-etag';
		};
		$this->assertSame('conflict', $this->reason(fn () => $this->service->savePage($this->wiki(), 'Home.md', 'mine', $page['etag'])));
		$this->assertSame('other', $this->files[self::W . '/Home.md']['content']);
		$this->assertSame([], $this->locks, 'the lock is released');
	}

	public function testSaveWhileAnotherSaveHoldsTheLock(): void {
		$page = $this->service->readPage($this->wiki(), 'Home.md');
		$this->locks['moondot/save/' . $this->files[self::W . '/Home.md']['id']] = true;
		$this->assertSame('locked', $this->reason(fn () => $this->service->savePage($this->wiki(), 'Home.md', 'mine', $page['etag'])));
	}

	public function testRefusesAHugePage(): void {
		$this->addFile(self::W . '/Huge.md', str_repeat('x', WikiService::MAX_PAGE_SIZE + 1));
		$this->assertSame('too_large', $this->reason(fn () => $this->service->readPage($this->wiki(), 'Huge.md')));
	}

	public function testSaveRefusesAReadOnlyPage(): void {
		$this->addFile(self::W . '/Shared.md', 'x', false);
		$etag = $this->files[self::W . '/Shared.md']['etag'];
		$this->assertSame('forbidden', $this->reason(fn () => $this->service->savePage($this->wiki(), 'Shared.md', 'y', $etag)));
	}

	public function testCreates(): void {
		$entry = $this->service->createPage($this->wiki(), 'Notes/New.md');
		$this->assertSame('Notes/New.md', $entry['path']);
		$this->assertSame('', $this->files[self::W . '/Notes/New.md']['content']);
		$this->service->createFolder($this->wiki(), 'Notes/Sub');
		$this->assertSame('folder', $this->files[self::W . '/Notes/Sub']['type']);
	}

	public function testCreateRefuses(): void {
		$this->assertSame('conflict', $this->reason(fn () => $this->service->createPage($this->wiki(), 'Home.md')));
		$this->assertSame('invalid', $this->reason(fn () => $this->service->createPage($this->wiki(), 'Home.txt')));
		$this->assertSame('invalid', $this->reason(fn () => $this->service->createPage($this->wiki(), '../Out.md')));
		$this->assertSame('not_found', $this->reason(fn () => $this->service->createPage($this->wiki(), 'Nope/New.md')));
		$this->assertSame('invalid', $this->reason(fn () => $this->service->createFolder($this->wiki(), '.htaccess')));
		$this->addFolder(self::W . '/ReadOnly', false);
		$this->assertSame('forbidden', $this->reason(fn () => $this->service->createPage($this->wiki(), 'ReadOnly/x.md')));
	}

	public function testMoves(): void {
		$entry = $this->service->move($this->wiki(), 'Notes', 'Empty/Notes');
		$this->assertSame('Empty/Notes', $entry['path']);
		$this->assertArrayHasKey(self::W . '/Empty/Notes/Recipes.md', $this->files);
		$this->service->move($this->wiki(), 'Home.md', 'Start.md');
		$this->assertArrayHasKey(self::W . '/Start.md', $this->files);
	}

	public function testMoveRefuses(): void {
		$this->assertSame('invalid', $this->reason(fn () => $this->service->move($this->wiki(), 'Notes', 'Notes/Inner/Notes')));
		$this->assertSame('invalid', $this->reason(fn () => $this->service->move($this->wiki(), '', 'Other')));
		$this->assertSame('conflict', $this->reason(fn () => $this->service->move($this->wiki(), 'Home.md', 'Notes/Recipes.md')));
		$this->assertSame('invalid', $this->reason(fn () => $this->service->move($this->wiki(), 'Home.md', '../Home.md')));
		$this->addFile(self::W . '/Locked.md', '', false);
		$this->assertSame('forbidden', $this->reason(fn () => $this->service->move($this->wiki(), 'Locked.md', 'x.md')));
	}

	public function testCopiesWithFreeNames(): void {
		$this->assertSame('Home (copy).md', $this->service->copy($this->wiki(), 'Home.md')['name']);
		$this->assertSame('Home (copy 2).md', $this->service->copy($this->wiki(), 'Home.md')['name']);
		$this->assertSame('Notes (copy)', $this->service->copy($this->wiki(), 'Notes')['name']);
		$this->addFile(self::W . '/Upper.MD');
		$this->assertSame('Upper (copy).MD', $this->service->copy($this->wiki(), 'Upper.MD')['name']);
		$this->assertArrayHasKey(self::W . '/Notes (copy)/Recipes.md', $this->files);
		$this->assertSame('invalid', $this->reason(fn () => $this->service->copy($this->wiki(), '')));
	}

	public function testDeletes(): void {
		$this->service->delete($this->wiki(), 'Notes');
		$this->assertArrayNotHasKey(self::W . '/Notes/Recipes.md', $this->files);
		$this->assertSame('invalid', $this->reason(fn () => $this->service->delete($this->wiki(), '')));
		$this->assertArrayHasKey(self::W, $this->files);
	}

	public function testPropertyTypesFromTheNearestVault(): void {
		$this->addFile(self::W . '/.obsidian/types.json', '{"types":{"due":"date","done":"checkbox","bad":3}}');
		$this->addFile(self::W . '/Notes/Vault/.obsidian/types.json', '{"types":{"due":"text"}}');
		$this->assertSame(['due' => 'date', 'done' => 'checkbox'], $this->service->propertyTypes($this->wiki(), 'Notes'));
		$this->assertSame(['due' => 'text'], $this->service->propertyTypes($this->wiki(), 'Notes/Vault'));
		$page = $this->service->readPage($this->wiki(), 'Home.md');
		$this->assertSame(['due' => 'date', 'done' => 'checkbox'], $page['propertyTypes']);
	}

	public function testPropertyTypesWithoutVault(): void {
		$this->assertSame([], $this->service->propertyTypes($this->wiki(), 'Notes'));
	}
}
