<?php

declare(strict_types=1);

// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace OCA\Moondot\Tests;

use OCP\Files\File;
use OCP\Files\Folder;
use OCP\Files\IRootFolder;
use OCP\Files\IUserFolder;
use OCP\Files\Node;
use OCP\Files\NotFoundException;
use OCP\Files\NotPermittedException;
use OCP\IL10N;
use PHPUnit\Framework\TestCase;

/**
 * An in-memory user's Files behind mocks of Nextcloud's Files API, answering as Nextcloud's
 * own classes do (OC\Files\Node\Folder and File, checked against a real server by
 * tests/server/check.sh): get() refuses a path with '..' with NotPermittedException and a
 * missing one with NotFoundException, paths are absolute ('/alice/files/...'), a folder's
 * listing holds its direct children, searchByMime() finds files at any depth (by the type's
 * first part when it has no `/`, as Nextcloud), getFirstNodeById() only at or below the folder,
 * a write changes the etag.
 */
abstract class FilesTestCase extends TestCase {
	protected const USER = 'alice';
	protected const HOME = '/alice/files';

	/** @var array<string, array{type: 'file'|'folder', content: string, etag: string, mtime: int, update: bool, create: bool, delete: bool, id: int}> */
	protected array $files = [];
	private int $nextId = 1;

	protected function setUp(): void {
		parent::setUp();
		$this->files = [];
		$this->addFolder(self::HOME);
	}

	protected function addFolder(string $path, bool $writable = true): void {
		$this->files[$path] = ['type' => 'folder', 'content' => '', 'etag' => 'e' . $this->nextId, 'mtime' => 1700000000, 'update' => $writable, 'create' => $writable, 'delete' => $writable, 'id' => $this->nextId++];
	}

	protected function addFile(string $path, string $content = '', bool $writable = true): void {
		foreach ($this->ancestors($path) as $ancestor) {
			if (!isset($this->files[$ancestor])) {
				$this->addFolder($ancestor);
			}
		}
		$this->files[$path] = ['type' => 'file', 'content' => $content, 'etag' => 'e' . $this->nextId, 'mtime' => 1700000000, 'update' => $writable, 'create' => false, 'delete' => $writable, 'id' => $this->nextId++];
	}

	protected function l10n(): IL10N {
		$l = $this->createStub(IL10N::class);
		$l->method('t')->willReturnCallback(static fn (string $text, array $parameters = []) => vsprintf($text, $parameters));
		return $l;
	}

	protected function rootFolder(): IRootFolder {
		$root = $this->createStub(IRootFolder::class);
		// Nextcloud after 35 declares getUserFolder(): IUserFolder (a Folder); 35 and older
		// return a plain Folder and have no IUserFolder.
		$class = interface_exists(IUserFolder::class) ? IUserFolder::class : Folder::class;
		$root->method('getUserFolder')->willReturnCallback(fn (string $uid) => $this->node('/' . $uid . '/files', $class));
		return $root;
	}

	/**
	 * The node at an absolute path (it must exist); a folder as $folderClass (Folder or an
	 * interface extending it).
	 *
	 * @param class-string<Folder> $folderClass
	 */
	protected function node(string $path, string $folderClass = Folder::class): Node {
		$info = $this->files[$path] ?? throw new NotFoundException($path);
		$node = $info['type'] === 'folder' ? $this->createStub($folderClass) : $this->createStub(File::class);
		$name = basename($path);
		$node->method('getPath')->willReturn($path);
		$node->method('getName')->willReturn($name);
		$node->method('getId')->willReturn($info['id']);
		$node->method('getEtag')->willReturnCallback(fn () => $this->files[$path]['etag'] ?? '');
		$node->method('getMTime')->willReturn($info['mtime']);
		$node->method('getSize')->willReturnCallback(fn () => strlen($this->files[$path]['content'] ?? ''));
		$node->method('getMimetype')->willReturn($info['type'] === 'folder' ? 'httpd/unix-directory' : (str_ends_with($name, '.md') || str_ends_with($name, '.markdown') ? 'text/markdown' : (str_ends_with($name, '.png') ? 'image/png' : 'application/octet-stream')));
		$node->method('isUpdateable')->willReturn($info['update']);
		$node->method('isCreatable')->willReturn($info['create']);
		$node->method('isDeletable')->willReturn($info['delete']);
		$node->method('isReadable')->willReturn(true);
		$node->method('delete')->willReturnCallback(function () use ($path) {
			foreach (array_keys($this->files) as $p) {
				if ($p === $path || str_starts_with($p, $path . '/')) {
					unset($this->files[$p]);
				}
			}
		});
		$node->method('move')->willReturnCallback(fn (string $target) => $this->transfer($path, $target, true));
		$node->method('copy')->willReturnCallback(fn (string $target) => $this->transfer($path, $target, false));
		if ($node instanceof File) {
			$node->method('getContent')->willReturnCallback(fn () => $this->files[$path]['content']);
			$node->method('putContent')->willReturnCallback(function (string $data) use ($path) {
				$this->files[$path]['content'] = $data;
				$this->files[$path]['etag'] = 'e' . $this->nextId++;
			});
			$node->method('fopen')->willReturnCallback(function () use ($path) {
				$handle = fopen('php://memory', 'r+');
				fwrite($handle, $this->files[$path]['content']);
				rewind($handle);
				return $handle;
			});
		}
		if ($node instanceof Folder) {
			$node->method('get')->willReturnCallback(fn (string $relative) => $this->node($this->child($path, $relative)));
			$node->method('nodeExists')->willReturnCallback(fn (string $relative) => isset($this->files[$this->child($path, $relative)]));
			$node->method('getDirectoryListing')->willReturnCallback(fn () => array_map(
				fn (string $p) => $this->node($p),
				array_values(array_filter(array_keys($this->files), static fn (string $p) => dirname($p) === $path && $p !== $path)),
			));
			$node->method('searchByMime')->willReturnCallback(fn (string $mime) => array_values(array_filter(array_map(
				fn (string $p) => $this->node($p),
				array_values(array_filter(array_keys($this->files), static fn (string $p) => str_starts_with($p, $path . '/'))),
			), static fn (Node $n) => str_contains($mime, '/') ? $n->getMimetype() === $mime : str_starts_with($n->getMimetype(), $mime . '/'))));
			// As Nextcloud: the node with that id at or below this folder, else null.
			$node->method('getFirstNodeById')->willReturnCallback(function (int $id) use ($path) {
				foreach ($this->files as $p => $info) {
					if ($info['id'] === $id && ($p === $path || str_starts_with($p, $path . '/'))) {
						return $this->node($p);
					}
				}
				return null;
			});
			$node->method('newFile')->willReturnCallback(function (string $relative, $content = null) use ($path) {
				$this->addFile($this->child($path, $relative), (string)$content);
				return $this->node($this->child($path, $relative));
			});
			$node->method('newFolder')->willReturnCallback(function (string $relative) use ($path) {
				$this->addFolder($this->child($path, $relative));
				return $this->node($this->child($path, $relative));
			});
		}
		return $node;
	}

	/** As OC\Files\Node\Folder::getFullPath(): a path with '..' is not permitted. */
	private function child(string $folder, string $relative): string {
		if (in_array('..', explode('/', $relative), true)) {
			throw new NotPermittedException('Invalid path "' . $relative . '"');
		}
		return rtrim($folder . '/' . trim($relative, '/'), '/');
	}

	private function transfer(string $from, string $to, bool $move): Node {
		if (isset($this->files[$to]) || !isset($this->files[dirname($to)])) {
			throw new NotPermittedException('Target exists or has no parent');
		}
		foreach (array_keys($this->files) as $p) {
			if ($p === $from || str_starts_with($p, $from . '/')) {
				$new = $to . substr($p, strlen($from));
				$this->files[$new] = $this->files[$p];
				$this->files[$new]['id'] = $move ? $this->files[$p]['id'] : $this->nextId++;
				if ($move) {
					unset($this->files[$p]);
				}
			}
		}
		return $this->node($to);
	}

	/** @return list<string> */
	private function ancestors(string $path): array {
		$result = [];
		for ($dir = dirname($path); strlen($dir) > strlen(self::HOME); $dir = dirname($dir)) {
			array_unshift($result, $dir);
		}
		return $result;
	}
}
