<?php

declare(strict_types=1);

// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace OCA\Moondot\Tests;

use OCA\Moondot\Controller\ApiController;
use OCA\Moondot\Service\BacklinkService;
use OCA\Moondot\Service\SearchService;
use OCA\Moondot\Service\SettingsService;
use OCA\Moondot\Service\WikiRoots;
use OCA\Moondot\Service\WikiService;
use OCP\Config\IUserConfig;
use OCP\Files\IFilenameValidator;
use OCP\ICacheFactory;
use OCP\IRequest;
use OCP\IUser;
use OCP\IUserSession;
use OCP\Lock\ILockingProvider;
use Psr\Log\LoggerInterface;

/** The controller over the real services and the fake Files: status codes and answers. */
class ApiControllerTest extends FilesTestCase {
	/** @var array<string, string> */
	private array $values = [];

	private function controller(bool $signedIn = true): ApiController {
		$config = $this->createStub(IUserConfig::class);
		$config->method('getValueString')->willReturnCallback(fn (string $uid, string $app, string $key, string $default = '') => $this->values[$key] ?? $default);
		$config->method('setValueString')->willReturnCallback(function (string $uid, string $app, string $key, string $value) {
			$this->values[$key] = $value;
			return true;
		});
		$user = $this->createStub(IUser::class);
		$user->method('getUID')->willReturn(self::USER);
		$session = $this->createStub(IUserSession::class);
		$session->method('getUser')->willReturn($signedIn ? $user : null);
		$settings = new SettingsService($config, $this->rootFolder(), $this->l10n());
		return new ApiController(
			$this->createStub(IRequest::class),
			$session,
			$settings,
			new WikiRoots($settings, $this->rootFolder(), $this->l10n()),
			new WikiService($this->createStub(IFilenameValidator::class), $this->createStub(ILockingProvider::class), $this->l10n()),
			new SearchService($this->createStub(ICacheFactory::class)),
			new BacklinkService($this->createStub(ICacheFactory::class)),
			$this->createStub(LoggerInterface::class),
		);
	}

	public function testWithoutRoot(): void {
		$response = $this->controller()->tree();
		$this->assertSame(412, $response->getStatus());
		$this->assertSame('no_root', $response->getData()['error']);
		$this->assertSame(['root' => '', 'rootName' => '', 'layout' => ''], $this->controller()->getSettings()->getData());
	}

	public function testFlow(): void {
		$this->addFile(self::HOME . '/Notes/Wiki/Home.md', '# Home');
		$controller = $this->controller();
		$this->assertSame(['root' => '/Notes/Wiki', 'rootName' => 'Wiki', 'layout' => 'side'], $controller->setSettings('/Notes/Wiki', 'side')->getData());
		$this->assertSame('Home.md', $controller->tree()->getData()['entries'][0]['path']);
		$page = $controller->getPage('Home.md')->getData();
		$this->assertSame(200, $controller->savePage('Home.md', 'new', $page['etag'])->getStatus());
		$conflict = $controller->savePage('Home.md', 'again', $page['etag']);
		$this->assertSame(409, $conflict->getStatus());
		$this->assertArrayHasKey('etag', $conflict->getData());
		$this->assertSame(201, $controller->createPage('New.md')->getStatus());
		$this->assertSame(400, $controller->getPage('../Home.md')->getStatus());
		$this->assertSame(404, $controller->getPage('Nope.md')->getStatus());
		$this->assertSame(400, $controller->savePage('Home.md', null, $conflict->getData()['etag'])->getStatus());
		$this->assertSame('new', $this->files[self::HOME . '/Notes/Wiki/Home.md']['content']);
		$this->assertSame(400, $controller->setSettings('/Nope', 'sideways')->getStatus());
		$this->assertSame('/Notes/Wiki', $this->values['wiki_root'], 'nothing stored when the layout is refused');
		$this->assertSame(200, $controller->delete('New.md')->getStatus());
		$this->assertSame(['Home.md'], $controller->pages()->getData()['pages']);
		$this->assertSame([], $controller->pages()->getData()['images']);
	}

	public function testBacklinks(): void {
		$this->addFile(self::HOME . '/Wiki/Home.md', 'See [[Plan]].');
		$this->addFile(self::HOME . '/Wiki/Plan.md', '# Plan');
		$controller = $this->controller();
		$controller->setSettings('/Wiki');
		$data = $controller->backlinks('Plan.md')->getData();
		$this->assertSame('Plan.md', $data['path']);
		$this->assertSame(['Home.md'], array_column($data['pages'], 'path'));
		$this->assertSame(404, $controller->backlinks('Nope.md')->getStatus());
		$this->assertSame(400, $controller->backlinks('../Plan.md')->getStatus());
	}

	public function testSignedOut(): void {
		$this->assertSame(401, $this->controller(false)->getSettings()->getStatus());
	}
}
