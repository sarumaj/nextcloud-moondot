<?php

declare(strict_types=1);

// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace OCA\Moondot\Tests;

use OCA\Moondot\Exception\WikiException;
use OCA\Moondot\Service\SettingsService;
use OCP\Config\IUserConfig;

class SettingsServiceTest extends FilesTestCase {
	/** @var array<string, string> */
	private array $values = [];

	private function service(): SettingsService {
		$config = $this->createStub(IUserConfig::class);
		$config->method('getValueString')->willReturnCallback(fn (string $uid, string $app, string $key, string $default = '') => $this->values["$uid/$app/$key"] ?? $default);
		$config->method('setValueString')->willReturnCallback(function (string $uid, string $app, string $key, string $value) {
			$this->values["$uid/$app/$key"] = $value;
			return true;
		});
		return new SettingsService($config, $this->rootFolder(), $this->l10n());
	}

	public function testRoot(): void {
		$this->addFolder(self::HOME . '/Wiki');
		$service = $this->service();
		$this->assertSame('', $service->getRoot(self::USER));
		$this->assertSame('/Wiki', $service->setRoot(self::USER, 'Wiki/'));
		$this->assertSame('/Wiki', $service->getRoot(self::USER));
	}

	public function testRootRefuses(): void {
		$this->addFile(self::HOME . '/a.md');
		$service = $this->service();
		foreach (['/' => 'invalid', '' => 'invalid', '/a.md' => 'invalid', '/Nope' => 'not_found', '/x/../y' => 'invalid'] as $root => $reason) {
			try {
				$service->setRoot(self::USER, (string)$root);
				$this->fail("accepted $root");
			} catch (WikiException $e) {
				$this->assertSame($reason, $e->getReason(), (string)$root);
			}
		}
		$this->assertSame('', $service->getRoot(self::USER));
	}

	public function testLayout(): void {
		$service = $this->service();
		$this->assertSame('', $service->getLayout(self::USER));
		$service->setLayout(self::USER, 'above');
		$this->assertSame('above', $service->getLayout(self::USER));
		$this->expectException(WikiException::class);
		$service->setLayout(self::USER, 'sideways');
	}
}
