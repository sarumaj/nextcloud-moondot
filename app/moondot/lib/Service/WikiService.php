<?php

declare(strict_types=1);

// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace OCA\Moondot\Service;

use OCA\Moondot\Exception\WikiException;
use OCP\Files\AlreadyExistsException;
use OCP\Files\File;
use OCP\Files\Folder;
use OCP\Files\GenericFileException;
use OCP\Files\IFilenameValidator;
use OCP\Files\InvalidPathException;
use OCP\Files\Node;
use OCP\Files\NotFoundException;
use OCP\Files\NotPermittedException;
use OCP\IL10N;
use OCP\Lock\ILockingProvider;
use OCP\Lock\LockedException;

/**
 * What the wiki does with files: list, read, save with a version check, create, move,
 * copy and delete. Every path is a wiki path and goes through Wiki's sandbox; every write
 * checks the node's permissions first, so that a read-only share answers with a message.
 *
 * @psalm-type Entry = array{name: string, path: string, type: 'folder'|'file', kind: string, mime: string, size: int|float, mtime: int, permissions: array{update: bool, create: bool, delete: bool}}
 */
class WikiService {
	/** The most copies "Name (copy N)" tried before giving up. */
	private const COPY_ATTEMPTS = 100;
	/** Obsidian's property types file, read when a vault's settings folder is in the wiki. */
	private const TYPES_FILE = '.obsidian/types.json';
	/** The largest page opened in the editor (bytes). */
	public const MAX_PAGE_SIZE = 10 * 1024 * 1024;

	public function __construct(
		private IFilenameValidator $filenameValidator,
		private ILockingProvider $locking,
		private IL10N $l,
	) {
	}

	/**
	 * One folder's entries, folders first, then by name (natural order, case ignored).
	 *
	 * @return list<Entry>
	 * @throws WikiException
	 */
	public function listFolder(Wiki $wiki, string $path, bool $all): array {
		$folder = $wiki->folder($path);
		$entries = [];
		try {
			$listing = $folder->getDirectoryListing();
		} catch (NotFoundException) {
			throw WikiException::notFound($this->l->t('"%s" was not found.', [Paths::name($path)]));
		}
		foreach ($listing as $node) {
			if (!$all && !$node instanceof Folder && !Paths::isPage($node->getName())) {
				continue;
			}
			try {
				$entry = $this->entry($wiki, $node);
			} catch (NotFoundException|InvalidPathException) {
				continue; // gone while listing
			}
			if ($entry !== null) {
				$entries[] = $entry;
			}
		}
		usort($entries, self::compareEntries(...));
		return $entries;
	}

	/**
	 * Every page of the wiki, as wiki paths (unsorted: the frontend orders them as the tree).
	 *
	 * @return list<string>
	 */
	public function listPages(Wiki $wiki): array {
		$paths = [];
		foreach ($wiki->root()->searchByMime('text/markdown') as $node) {
			$path = $wiki->pathOf($node);
			if ($path !== null && $node instanceof File && Paths::isPage($node->getName())) {
				$paths[] = $path;
			}
		}
		sort($paths, SORT_STRING);
		return array_values(array_unique($paths));
	}

	/**
	 * Every image of the wiki, as wiki paths: what wikilinks embed (`![[photo.png]]`) by name.
	 *
	 * @return list<string>
	 */
	public function listImages(Wiki $wiki): array {
		$paths = [];
		foreach ($wiki->root()->searchByMime('image') as $node) {
			$path = $wiki->pathOf($node);
			if ($path !== null && $node instanceof File) {
				$paths[] = $path;
			}
		}
		sort($paths, SORT_STRING);
		return array_values(array_unique($paths));
	}

	/**
	 * @return array{path: string, name: string, content: string, etag: string, mtime: int, permissions: array{update: bool, create: bool, delete: bool}, propertyTypes: array<string, string>}
	 * @throws WikiException
	 */
	public function readPage(Wiki $wiki, string $path): array {
		$file = $wiki->page($path);
		if ($file->getSize() > self::MAX_PAGE_SIZE) {
			throw WikiException::tooLarge($this->l->t('"%s" is too large to open here.', [$file->getName()]));
		}
		try {
			$content = $file->getContent();
		} catch (NotPermittedException|GenericFileException) {
			throw WikiException::forbidden($this->l->t('"%s" cannot be read.', [$file->getName()]));
		} catch (LockedException) {
			throw WikiException::locked($this->l->t('"%s" is locked. Try again in a moment.', [$file->getName()]));
		}
		return [
			'path' => $path,
			'name' => $file->getName(),
			'content' => $content,
			'etag' => $file->getEtag(),
			'mtime' => $file->getMTime(),
			'permissions' => self::permissions($file),
			'propertyTypes' => $this->propertyTypes($wiki, Paths::parent($path)),
		];
	}

	/**
	 * Saves a page when it is still the version the editor loaded. The check and the write
	 * hold a lock of the app's own per file, so that of two saves from the same version only
	 * the first is written (Nextcloud's file lock is taken by the write itself and cannot
	 * span the check).
	 *
	 * @return array{path: string, etag: string, mtime: int}
	 * @throws WikiException conflict (with the current etag) when it changed in between
	 */
	public function savePage(Wiki $wiki, string $path, string $content, string $etag): array {
		$file = $wiki->page($path);
		if (!$file->isUpdateable()) {
			throw WikiException::forbidden($this->l->t('You may not change "%s".', [$file->getName()]));
		}
		$key = 'moondot/save/' . $file->getId();
		try {
			$this->locking->acquireLock($key, ILockingProvider::LOCK_EXCLUSIVE);
		} catch (LockedException) {
			throw WikiException::locked($this->l->t('"%s" is being saved. Try again in a moment.', [$file->getName()]));
		}
		try {
			// Again after taking the lock: the file as it is now, not as before.
			$file = $wiki->page($path);
			if ($file->getEtag() !== $etag) {
				throw WikiException::conflict(
					$this->l->t('"%s" was changed elsewhere since you opened it.', [$file->getName()]),
					['etag' => $file->getEtag()],
				);
			}
			$file->putContent($content);
		} catch (LockedException) {
			throw WikiException::locked($this->l->t('"%s" is locked. Try again in a moment.', [$file->getName()]));
		} catch (NotPermittedException|GenericFileException) {
			throw WikiException::forbidden($this->l->t('"%s" could not be saved.', [$file->getName()]));
		} finally {
			$this->locking->releaseLock($key, ILockingProvider::LOCK_EXCLUSIVE);
		}
		$saved = $wiki->page($path);
		return ['path' => $path, 'etag' => $saved->getEtag(), 'mtime' => $saved->getMTime()];
	}

	/**
	 * @return Entry
	 * @throws WikiException
	 */
	public function createPage(Wiki $wiki, string $path): array {
		if (!Paths::isPage(Paths::name($path))) {
			throw WikiException::invalid($this->l->t('A page\'s name ends in .md.'));
		}
		return $this->create($wiki, $path, false);
	}

	/**
	 * @return Entry
	 * @throws WikiException
	 */
	public function createFolder(Wiki $wiki, string $path): array {
		return $this->create($wiki, $path, true);
	}

	/**
	 * Renames or moves, never over an existing name, never the root, never a folder into itself.
	 *
	 * @return Entry the node at its new place
	 * @throws WikiException
	 */
	public function move(Wiki $wiki, string $from, string $to): array {
		$node = $this->changeable($wiki, $from);
		$this->checkName($to);
		if (Paths::isWithin($to, $from)) {
			throw WikiException::invalid($this->l->t('A folder cannot be moved into itself.'));
		}
		$target = $wiki->folder(Paths::parent($to));
		if (!$target->isCreatable()) {
			throw WikiException::forbidden($this->l->t('You may not add anything to this folder.'));
		}
		if ($target->nodeExists(Paths::name($to))) {
			throw WikiException::conflict($this->l->t('"%s" already exists there.', [Paths::name($to)]));
		}
		try {
			$moved = $node->move($wiki->fullPath($to));
		} catch (AlreadyExistsException) {
			throw WikiException::conflict($this->l->t('"%s" already exists there.', [Paths::name($to)]));
		} catch (NotPermittedException|InvalidPathException|NotFoundException) {
			throw WikiException::forbidden($this->l->t('"%s" could not be moved.', [$node->getName()]));
		} catch (LockedException) {
			throw WikiException::locked($this->l->t('"%s" is locked. Try again in a moment.', [$node->getName()]));
		}
		return $this->entryOrFail($wiki, $moved);
	}

	/**
	 * Duplicates beside the original as "Name (copy).ext", "Name (copy 2).ext", ...
	 *
	 * @return Entry the copy
	 * @throws WikiException
	 */
	public function copy(Wiki $wiki, string $from): array {
		if ($from === '') {
			throw WikiException::invalid($this->l->t('The Moondot folder cannot be duplicated.'));
		}
		$node = $wiki->resolve($from);
		$parent = $wiki->folder(Paths::parent($from));
		if (!$parent->isCreatable()) {
			throw WikiException::forbidden($this->l->t('You may not add anything to this folder.'));
		}
		$name = $node->getName();
		$extension = $node instanceof File ? Paths::extension($name) : '';
		// The extension as written ('.MD' stays '.MD').
		$suffix = $extension === '' ? '' : substr($name, -strlen($extension) - 1);
		$stem = substr($name, 0, strlen($name) - strlen($suffix));
		for ($i = 1; $i <= self::COPY_ATTEMPTS; $i++) {
			$label = $i === 1 ? $this->l->t('copy') : $this->l->t('copy %d', [$i]);
			$candidate = $stem . ' (' . $label . ')' . $suffix;
			$target = Paths::join(Paths::parent($from), $candidate);
			$this->checkName($target);
			if ($parent->nodeExists($candidate)) {
				continue;
			}
			try {
				$copy = $node->copy($wiki->fullPath($target));
			} catch (AlreadyExistsException) {
				continue; // taken meanwhile: the next name
			} catch (NotPermittedException|InvalidPathException|NotFoundException) {
				throw WikiException::forbidden($this->l->t('"%s" could not be duplicated.', [$name]));
			} catch (LockedException) {
				throw WikiException::locked($this->l->t('"%s" is locked. Try again in a moment.', [$name]));
			}
			return $this->entryOrFail($wiki, $copy);
		}
		throw WikiException::conflict($this->l->t('There are too many copies of "%s" already.', [$name]));
	}

	/**
	 * Deletes (into the trash bin when Nextcloud's is on, as in Files).
	 *
	 * @throws WikiException
	 */
	public function delete(Wiki $wiki, string $path): void {
		$node = $this->changeable($wiki, $path);
		try {
			$node->delete();
		} catch (NotPermittedException|NotFoundException|InvalidPathException) {
			throw WikiException::forbidden($this->l->t('"%s" could not be deleted.', [$node->getName()]));
		} catch (LockedException) {
			throw WikiException::locked($this->l->t('"%s" is locked. Try again in a moment.', [$node->getName()]));
		}
	}

	/**
	 * The property types Obsidian recorded (".obsidian/types.json") in the nearest folder from
	 * $folder up to the wiki root that has one; empty without.
	 *
	 * @return array<string, string>
	 */
	public function propertyTypes(Wiki $wiki, string $folder): array {
		while (true) {
			try {
				$node = $wiki->resolve(Paths::join($folder, self::TYPES_FILE));
				if ($node instanceof File && $node->getSize() <= 1024 * 1024) {
					$data = json_decode($node->getContent(), true);
					$types = is_array($data) && is_array($data['types'] ?? null) ? $data['types'] : [];
					return array_filter($types, static fn ($type, $name) => is_string($type) && is_string($name), ARRAY_FILTER_USE_BOTH);
				}
			} catch (WikiException|NotPermittedException|NotFoundException|InvalidPathException|GenericFileException|LockedException) {
				// none here, or unreadable: look further up
			}
			if ($folder === '') {
				return [];
			}
			$folder = Paths::parent($folder);
		}
	}

	/** @return Entry|null */
	public function entry(Wiki $wiki, Node $node): ?array {
		$path = $wiki->pathOf($node);
		if ($path === null || $path === '') {
			return null;
		}
		$isFolder = $node instanceof Folder;
		try {
			$size = $node->getSize(false);
		} catch (InvalidPathException|NotFoundException) {
			$size = 0;
		}
		return [
			'name' => $node->getName(),
			'path' => $path,
			'type' => $isFolder ? 'folder' : 'file',
			'kind' => $isFolder ? 'folder' : Paths::kind($node->getName()),
			'mime' => $node->getMimetype(),
			'size' => $size,
			'mtime' => $node->getMTime(),
			'permissions' => self::permissions($node),
		];
	}

	/** @return array{update: bool, create: bool, delete: bool} */
	public static function permissions(Node $node): array {
		return [
			'update' => $node->isUpdateable(),
			'create' => $node instanceof Folder && $node->isCreatable(),
			'delete' => $node->isDeletable(),
		];
	}

	/** @param Entry $a @param Entry $b */
	public static function compareEntries(array $a, array $b): int {
		if ($a['type'] !== $b['type']) {
			return $a['type'] === 'folder' ? -1 : 1;
		}
		return strnatcasecmp($a['name'], $b['name']) ?: strcmp($a['name'], $b['name']);
	}

	/**
	 * @return Entry
	 * @throws WikiException
	 */
	private function create(Wiki $wiki, string $path, bool $folder): array {
		$this->checkName($path);
		$parent = $wiki->folder(Paths::parent($path));
		if (!$parent->isCreatable()) {
			throw WikiException::forbidden($this->l->t('You may not add anything to this folder.'));
		}
		$name = Paths::name($path);
		if ($parent->nodeExists($name)) {
			throw WikiException::conflict($this->l->t('"%s" already exists there.', [$name]));
		}
		try {
			$node = $folder ? $parent->newFolder($name) : $parent->newFile($name, '');
		} catch (AlreadyExistsException) {
			throw WikiException::conflict($this->l->t('"%s" already exists there.', [$name]));
		} catch (NotPermittedException|InvalidPathException|GenericFileException) {
			throw WikiException::forbidden($this->l->t('"%s" could not be created.', [$name]));
		}
		return $this->entryOrFail($wiki, $node);
	}

	/**
	 * The node at a path that may be renamed, moved or deleted: not the root, deletable.
	 *
	 * @throws WikiException
	 */
	private function changeable(Wiki $wiki, string $path): Node {
		if ($path === '') {
			throw WikiException::invalid($this->l->t('The Moondot folder itself cannot be changed here.'));
		}
		$node = $wiki->resolve($path);
		if (!$node->isDeletable()) {
			throw WikiException::forbidden($this->l->t('You may not move or delete "%s".', [$node->getName()]));
		}
		return $node;
	}

	/**
	 * A new name must be a valid wiki path and a file name the server accepts.
	 *
	 * @throws WikiException
	 */
	private function checkName(string $path): void {
		if ($path === '' || !Paths::isValid($path)) {
			throw WikiException::invalid($this->l->t('This is not a valid name.'));
		}
		try {
			$this->filenameValidator->validateFilename(Paths::name($path));
		} catch (InvalidPathException $e) {
			throw WikiException::invalid($e->getMessage() !== '' ? $e->getMessage() : $this->l->t('This is not a valid name.'));
		}
	}

	/**
	 * @return Entry
	 * @throws WikiException
	 */
	private function entryOrFail(Wiki $wiki, Node $node): array {
		$entry = $this->entry($wiki, $node);
		if ($entry === null) {
			throw WikiException::forbidden($this->l->t('This is outside the Moondot folder.'));
		}
		return $entry;
	}
}
