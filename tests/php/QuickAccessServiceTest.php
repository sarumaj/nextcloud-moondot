<?php

declare(strict_types=1);

// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace OCA\Moondot\Tests;

use OCA\Moondot\Exception\WikiException;
use OCA\Moondot\Service\QuickAccessService;
use OCA\Moondot\Service\Wiki;
use OCA\Moondot\Service\WikiService;
use OCP\Config\IUserConfig;
use OCP\Files\Folder;
use OCP\Files\IFilenameValidator;
use OCP\ITagManager;
use OCP\ITags;
use OCP\Lock\ILockingProvider;

class QuickAccessServiceTest extends FilesTestCase {
	private const W = self::HOME . '/Wiki';
	/** @var array<string, array> */
	private array $values = [];
	/** @var list<int> */
	private array $favoriteIds = [];

	private function service(): QuickAccessService {
		$config = $this->createStub(IUserConfig::class);
		$config->method('getValueArray')->willReturnCallback(fn (string $uid, string $app, string $key, array $default = []) => $this->values["$uid/$key"] ?? $default);
		$config->method('setValueArray')->willReturnCallback(function (string $uid, string $app, string $key, array $value) {
			$this->values["$uid/$key"] = $value;
			return true;
		});
		$tags = $this->createStub(ITags::class);
		$tags->method('getFavorites')->willReturnCallback(fn () => $this->favoriteIds);
		$tagManager = $this->createStub(ITagManager::class);
		// The files' tags of this user (Files' favourites).
		$tagManager->method('load')->willReturnCallback(fn (string $type, array $defaults, bool $shared, string $uid) => $type === 'files' && $uid === self::USER ? $tags : null);
		$wikiService = new WikiService($this->createStub(IFilenameValidator::class), $this->createStub(ILockingProvider::class), $this->l10n());
		return new QuickAccessService($config, $tagManager, $wikiService);
	}

	private function wiki(string $path = self::W): Wiki {
		$root = $this->node($path);
		$this->assertInstanceOf(Folder::class, $root);
		return new Wiki($root, $this->l10n());
	}

	protected function setUp(): void {
		parent::setUp();
		$this->addFile(self::W . '/Home.md', '# Home');
		$this->addFile(self::W . '/Notes/Plan.md', '# Plan');
		$this->addFile(self::W . '/Notes/Recipes.md', '# Recipes');
		$this->addFile(self::W . '/photo.png', 'png');
		$this->addFile(self::HOME . '/Other/Page.md', '# Other');
	}

	public function testRecentNewestFirstWithoutRepeats(): void {
		$service = $this->service();
		$this->assertSame([], $service->recent($this->wiki(), self::USER));
		$service->visit($this->wiki(), self::USER, 'Home.md');
		$service->visit($this->wiki(), self::USER, 'Notes/Plan.md');
		$this->assertSame(['Home.md', 'Notes/Plan.md'], $service->visit($this->wiki(), self::USER, 'Home.md'));
	}

	public function testRecentKeepsTen(): void {
		for ($i = 0; $i < 12; $i++) {
			$this->addFile(self::W . "/P$i.md");
			$this->service()->visit($this->wiki(), self::USER, "P$i.md");
		}
		$recent = $this->service()->recent($this->wiki(), self::USER);
		$this->assertCount(QuickAccessService::MAX_RECENT, $recent);
		$this->assertSame('P11.md', $recent[0]);
	}

	public function testOnlyPagesOfTheWiki(): void {
		$service = $this->service();
		foreach (['photo.png', 'Notes', 'Nope.md', '../Other/Page.md'] as $path) {
			try {
				$service->visit($this->wiki(), self::USER, $path);
				$this->fail("$path was recorded");
			} catch (WikiException) {
				$this->addToAssertionCount(1);
			}
		}
		$this->assertSame([], $service->recent($this->wiki(), self::USER));
	}

	public function testGonePagesLeftOutAndAnotherRootStartsAgain(): void {
		$service = $this->service();
		$service->visit($this->wiki(), self::USER, 'Notes/Plan.md');
		$service->visit($this->wiki(), self::USER, 'Home.md');
		unset($this->files[self::W . '/Home.md']);
		$this->assertSame(['Notes/Plan.md'], $service->recent($this->wiki(), self::USER));
		$this->assertSame([], $service->recent($this->wiki(self::HOME . '/Other'), self::USER));
	}

	public function testMovedPagesAndFolders(): void {
		$service = $this->service();
		$service->visit($this->wiki(), self::USER, 'Notes/Plan.md');
		$service->visit($this->wiki(), self::USER, 'Home.md');
		$this->move(self::W . '/Home.md', self::W . '/Start.md');
		$service->moved($this->wiki(), self::USER, 'Home.md', 'Start.md');
		$this->move(self::W . '/Notes', self::W . '/Kitchen');
		$service->moved($this->wiki(), self::USER, 'Notes', 'Kitchen');
		$this->assertSame(['Start.md', 'Kitchen/Plan.md'], $service->recent($this->wiki(), self::USER));
	}

	public function testDeletedPagesLeaveAndAMoveOntoTheirNameIsThereOnce(): void {
		$service = $this->service();
		$service->visit($this->wiki(), self::USER, 'Notes/Plan.md');
		$service->visit($this->wiki(), self::USER, 'Notes/Recipes.md');
		$service->visit($this->wiki(), self::USER, 'Home.md');
		unset($this->files[self::W . '/Home.md']);
		$service->deleted($this->wiki(), self::USER, 'Home.md');
		$this->addFile(self::W . '/Home.md', 'a new page');
		$this->assertSame(['Notes/Recipes.md', 'Notes/Plan.md'], $service->recent($this->wiki(), self::USER));
		// Plan deleted outside the app (still stored), then Recipes renamed onto its name.
		unset($this->files[self::W . '/Notes/Plan.md']);
		$this->move(self::W . '/Notes/Recipes.md', self::W . '/Notes/Plan.md');
		$service->moved($this->wiki(), self::USER, 'Notes/Recipes.md', 'Notes/Plan.md');
		$this->assertSame(['Notes/Plan.md'], $service->recent($this->wiki(), self::USER));
		$service->deleted($this->wiki(), self::USER, 'Notes');
		$this->assertSame([], $service->recent($this->wiki(), self::USER));
	}

	public function testFavoritesInsideTheWikiFoldersFirst(): void {
		$this->favoriteIds = [
			$this->files[self::W . '/Notes/Plan.md']['id'],
			$this->files[self::HOME . '/Other/Page.md']['id'],
			$this->files[self::W . '/Notes']['id'],
			$this->files[self::W]['id'],
			999999,
			$this->files[self::W . '/Home.md']['id'],
		];
		$entries = $this->service()->favorites($this->wiki(), self::USER);
		$this->assertSame(['Notes', 'Home.md', 'Notes/Plan.md'], array_column($entries, 'path'));
		$this->assertSame(['folder', 'file', 'file'], array_column($entries, 'type'));
	}

	private function move(string $from, string $to): void {
		foreach ($this->files as $path => $info) {
			if ($path === $from || str_starts_with($path, $from . '/')) {
				unset($this->files[$path]);
				$this->files[$to . substr($path, strlen($from))] = $info;
			}
		}
	}
}
