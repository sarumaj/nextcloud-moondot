<?php

declare(strict_types=1);

// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace OCA\Moondot\Controller;

use OCA\Moondot\AppInfo\Application;
use OCA\Moondot\Exception\WikiException;
use OCA\Moondot\Service\BacklinkService;
use OCA\Moondot\Service\Paths;
use OCA\Moondot\Service\QuickAccessService;
use OCA\Moondot\Service\SearchService;
use OCA\Moondot\Service\SettingsService;
use OCA\Moondot\Service\WikiRoots;
use OCA\Moondot\Service\WikiService;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\JSONResponse;
use OCP\Files\InvalidPathException;
use OCP\Files\NotFoundException;
use OCP\Files\NotPermittedException;
use OCP\Files\StorageNotAvailableException;
use OCP\IRequest;
use OCP\IUserSession;
use OCP\Lock\LockedException;
use Psr\Log\LoggerInterface;

/**
 * The wiki's JSON API (/apps/moondot/api/v1). Every route needs a signed-in user and
 * Nextcloud's CSRF token; paths are wiki paths. A refusal answers
 * {"error": reason, "message": text} with its status (WikiException).
 */
class ApiController extends Controller {
	public function __construct(
		IRequest $request,
		private IUserSession $userSession,
		private SettingsService $settings,
		private WikiRoots $roots,
		private WikiService $wiki,
		private SearchService $search,
		private BacklinkService $backlinks,
		private QuickAccessService $quickAccess,
		private LoggerInterface $logger,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	#[NoAdminRequired]
	public function getSettings(): JSONResponse {
		return $this->run(fn (string $uid) => $this->settingsOf($uid));
	}

	#[NoAdminRequired]
	/** Changes what is given: the root, the layout, or both. */
	public function setSettings(?string $root = null, ?string $layout = null): JSONResponse {
		return $this->run(function (string $uid) use ($root, $layout) {
			// Both checked before either is stored.
			if ($layout !== null) {
				$this->settings->checkLayout($layout);
			}
			if ($root !== null) {
				$this->settings->setRoot($uid, $root);
			}
			if ($layout !== null) {
				$this->settings->setLayout($uid, $layout);
			}
			return $this->settingsOf($uid);
		});
	}

	#[NoAdminRequired]
	public function tree(string $path = '', bool $all = false): JSONResponse {
		return $this->run(fn (string $uid) => [
			'path' => $path,
			'entries' => $this->wiki->listFolder($this->roots->open($uid), $path, $all),
		]);
	}

	#[NoAdminRequired]
	public function pages(): JSONResponse {
		return $this->run(function (string $uid) {
			$wiki = $this->roots->open($uid);
			return ['pages' => $this->wiki->listPages($wiki), 'images' => $this->wiki->listImages($wiki)];
		});
	}

	#[NoAdminRequired]
	public function getPage(string $path = ''): JSONResponse {
		return $this->run(fn (string $uid) => $this->wiki->readPage($this->roots->open($uid), $path));
	}

	#[NoAdminRequired]
	public function savePage(string $path = '', ?string $content = null, string $etag = ''): JSONResponse {
		return $this->run(function (string $uid) use ($path, $content, $etag) {
			if ($content === null) {
				// An empty page is sent as "", never as nothing: a request without content changes nothing.
				throw WikiException::invalid('The page\'s content is missing.');
			}
			return $this->wiki->savePage($this->roots->open($uid), $path, $content, $etag);
		});
	}

	#[NoAdminRequired]
	public function createPage(string $path = ''): JSONResponse {
		return $this->run(fn (string $uid) => $this->wiki->createPage($this->roots->open($uid), $path), Http::STATUS_CREATED);
	}

	#[NoAdminRequired]
	public function createFolder(string $path = ''): JSONResponse {
		return $this->run(fn (string $uid) => $this->wiki->createFolder($this->roots->open($uid), $path), Http::STATUS_CREATED);
	}

	#[NoAdminRequired]
	public function move(string $from = '', string $to = ''): JSONResponse {
		return $this->run(function (string $uid) use ($from, $to) {
			$wiki = $this->roots->open($uid);
			$moved = $this->wiki->move($wiki, $from, $to);
			$this->afterwards(fn () => $this->quickAccess->moved($wiki, $uid, $from, $moved['path']));
			return $moved;
		});
	}

	#[NoAdminRequired]
	public function copy(string $from = ''): JSONResponse {
		return $this->run(fn (string $uid) => $this->wiki->copy($this->roots->open($uid), $from), Http::STATUS_CREATED);
	}

	#[NoAdminRequired]
	public function delete(string $path = ''): JSONResponse {
		return $this->run(function (string $uid) use ($path) {
			$wiki = $this->roots->open($uid);
			$this->wiki->delete($wiki, $path);
			$this->afterwards(fn () => $this->quickAccess->deleted($wiki, $uid, $path));
			return ['path' => $path];
		});
	}

	#[NoAdminRequired]
	public function search(string $q = ''): JSONResponse {
		return $this->run(fn (string $uid) => ['query' => $q] + $this->search->search($this->roots->open($uid), $uid, $q));
	}

	#[NoAdminRequired]
	/** The pages with links that may go to a page; the browser keeps those that do. */
	public function backlinks(string $path = ''): JSONResponse {
		return $this->run(function (string $uid) use ($path) {
			$wiki = $this->roots->open($uid);
			$wiki->page($path);
			return ['path' => $path] + $this->backlinks->candidates($wiki, $uid, $path);
		});
	}

	#[NoAdminRequired]
	/** The recent pages, newest first. */
	public function recent(): JSONResponse {
		return $this->run(fn (string $uid) => ['pages' => $this->quickAccess->recent($this->roots->open($uid), $uid)]);
	}

	#[NoAdminRequired]
	/** A page was opened: first in the recent pages. */
	public function visit(string $path = ''): JSONResponse {
		return $this->run(fn (string $uid) => ['pages' => $this->quickAccess->visit($this->roots->open($uid), $uid, $path)]);
	}

	#[NoAdminRequired]
	/** The user's favourites (Nextcloud's, as in Files) inside the wiki. */
	public function favorites(): JSONResponse {
		return $this->run(fn (string $uid) => ['entries' => $this->quickAccess->favorites($this->roots->open($uid), $uid)]);
	}

	/**
	 * The recent pages kept up to date after a file action that was done: a failure there is
	 * logged, never an error of the action.
	 */
	private function afterwards(callable $update): void {
		try {
			$update();
		} catch (\Exception $e) {
			$this->logger->warning('Moondot: the recent pages were not updated: ' . $e->getMessage(), ['exception' => $e]);
		}
	}

	private function filesError(\Exception $e): JSONResponse {
		return match (true) {
			$e instanceof NotFoundException => new JSONResponse(['error' => 'not_found', 'message' => 'Not found.'], Http::STATUS_NOT_FOUND),
			$e instanceof InvalidPathException => new JSONResponse(['error' => 'invalid', 'message' => 'Invalid path.'], Http::STATUS_BAD_REQUEST),
			$e instanceof NotPermittedException => new JSONResponse(['error' => 'forbidden', 'message' => 'Not permitted.'], Http::STATUS_FORBIDDEN),
			$e instanceof LockedException => new JSONResponse(['error' => 'locked', 'message' => 'Locked.'], Http::STATUS_LOCKED),
			default => new JSONResponse(['error' => 'unavailable', 'message' => 'The storage is not available.'], Http::STATUS_SERVICE_UNAVAILABLE),
		};
	}

	/** @return array{root: string, rootName: string, layout: string} */
	private function settingsOf(string $uid): array {
		$root = $this->settings->getRoot($uid);
		return [
			'root' => $root,
			'rootName' => $root === '' ? '' : Paths::name(ltrim($root, '/')),
			'layout' => $this->settings->getLayout($uid),
		];
	}

	/**
	 * Runs an action for the signed-in user and turns its result or refusal into JSON.
	 *
	 * @param callable(string): array<string, mixed> $action
	 */
	private function run(callable $action, int $status = Http::STATUS_OK): JSONResponse {
		$user = $this->userSession->getUser();
		if ($user === null) {
			return new JSONResponse(['error' => 'unauthorized', 'message' => 'Not signed in.'], Http::STATUS_UNAUTHORIZED);
		}
		try {
			return new JSONResponse($action($user->getUID()), $status);
		} catch (WikiException $e) {
			return new JSONResponse(['error' => $e->getReason(), 'message' => $e->getMessage()] + $e->getData(), $e->getStatus());
		} catch (NotFoundException|InvalidPathException|NotPermittedException|LockedException|StorageNotAvailableException $e) {
			// The Files API's expected failures the services did not map (a file gone meanwhile, a
			// storage away): an answer, not a 500, and nothing of the exception's text to the browser.
			$this->logger->info('Moondot: ' . $e::class . ': ' . $e->getMessage(), ['exception' => $e]);
			return $this->filesError($e);
		}
	}
}
