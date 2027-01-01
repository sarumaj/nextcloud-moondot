<?php

declare(strict_types=1);

// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace OCA\Moondot\Service;

use OCA\Moondot\Exception\WikiException;
use OCP\Files\File;
use OCP\Files\Folder;
use OCP\Files\InvalidPathException;
use OCP\Files\Node;
use OCP\Files\NotFoundException;
use OCP\Files\NotPermittedException;
use OCP\IL10N;

/**
 * A user's wiki root, opened: the path sandbox. Wiki paths become nodes only through the
 * root folder's own get() (Nextcloud's Files API, with the user's permissions, shares and
 * storages), and a node counts as inside only when its full path is the root's or below it.
 */
class Wiki {
	public function __construct(
		private Folder $root,
		private IL10N $l,
	) {
	}

	public function root(): Folder {
		return $this->root;
	}

	/**
	 * The node of a wiki path.
	 *
	 * @throws WikiException invalid for a malformed path, not_found when nothing is there
	 */
	public function resolve(string $path): Node {
		if (!Paths::isValid($path)) {
			throw WikiException::invalid($this->l->t('This is not a valid path in the Moondot folder.'));
		}
		if ($path === '') {
			return $this->root;
		}
		try {
			$node = $this->root->get($path);
		} catch (NotFoundException) {
			throw WikiException::notFound($this->l->t('"%s" was not found.', [Paths::name($path)]));
		} catch (NotPermittedException|InvalidPathException) {
			throw WikiException::invalid($this->l->t('This is not a valid path in the Moondot folder.'));
		}
		if ($this->pathOf($node) === null) {
			throw WikiException::forbidden($this->l->t('This is outside the Moondot folder.'));
		}
		return $node;
	}

	/** @throws WikiException */
	public function folder(string $path): Folder {
		$node = $this->resolve($path);
		if (!$node instanceof Folder) {
			throw WikiException::invalid($this->l->t('"%s" is not a folder.', [Paths::name($path)]));
		}
		return $node;
	}

	/** @throws WikiException */
	public function page(string $path): File {
		$node = $this->resolve($path);
		if (!$node instanceof File || !Paths::isPage($node->getName())) {
			throw WikiException::invalid($this->l->t('Only Markdown files open as pages.'));
		}
		return $node;
	}

	/** The wiki path of a node, or null when it is not inside the root. */
	public function pathOf(Node $node): ?string {
		$rootPath = $this->root->getPath();
		$path = $node->getPath();
		if ($path === $rootPath) {
			return '';
		}
		if (!str_starts_with($path, $rootPath . '/')) {
			return null;
		}
		$relative = substr($path, strlen($rootPath) + 1);
		return Paths::isValid($relative) ? $relative : null;
	}

	/** The full path in Nextcloud's view of a wiki path (for move and copy targets). */
	public function fullPath(string $path): string {
		return $path === '' ? $this->root->getPath() : $this->root->getPath() . '/' . $path;
	}
}
