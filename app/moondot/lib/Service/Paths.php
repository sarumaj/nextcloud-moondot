<?php

declare(strict_types=1);

// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace OCA\Moondot\Service;

/**
 * Wiki paths: relative to the wiki root, '/'-separated, without a leading or trailing slash;
 * '' is the root. A path that would need normalising is refused rather than interpreted, so
 * that no spelling of a path reaches outside the root.
 */
final class Paths {
	/** The extensions of the files the wiki opens as pages (lower case). */
	public const PAGE_EXTENSIONS = ['md', 'markdown'];

	private function __construct() {
	}

	/** Whether $path is a well-formed wiki path ('' included). */
	public static function isValid(string $path): bool {
		if ($path === '') {
			return true;
		}
		if (strlen($path) > 4096 || str_contains($path, '\\') || preg_match('/[\x00-\x1f\x7f]/', $path) === 1) {
			return false;
		}
		foreach (explode('/', $path) as $segment) {
			if ($segment === '' || $segment === '.' || $segment === '..' || strlen($segment) > 255) {
				return false;
			}
		}
		return true;
	}

	/** The folder part of a wiki path ('' for a top-level entry). */
	public static function parent(string $path): string {
		$slash = strrpos($path, '/');
		return $slash === false ? '' : substr($path, 0, $slash);
	}

	/** The last segment of a wiki path. */
	public static function name(string $path): string {
		$slash = strrpos($path, '/');
		return $slash === false ? $path : substr($path, $slash + 1);
	}

	public static function join(string $folder, string $name): string {
		return $folder === '' ? $name : $folder . '/' . $name;
	}

	/** The lower-case extension of a name, '' without one ('.hidden' has none). */
	public static function extension(string $name): string {
		$dot = strrpos($name, '.');
		return $dot === false || $dot === 0 ? '' : strtolower(substr($name, $dot + 1));
	}

	public static function isPage(string $name): bool {
		return in_array(self::extension($name), self::PAGE_EXTENSIONS, true);
	}

	/** Whether $path is $ancestor or inside it. */
	public static function isWithin(string $path, string $ancestor): bool {
		return $ancestor === '' || $path === $ancestor || str_starts_with($path, $ancestor . '/');
	}

	/** The icon family of a file, as Markdown Wiki had them. */
	public static function kind(string $name): string {
		$extension = self::extension($name);
		return match (true) {
			in_array($extension, self::PAGE_EXTENSIONS, true) => 'markdown',
			in_array($extension, ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif'], true) => 'image',
			$extension === 'pdf' => 'pdf',
			in_array($extension, ['txt', 'log', 'csv'], true) => 'text',
			in_array($extension, ['json', 'xml', 'yaml', 'yml', 'toml', 'ini', 'conf', 'js', 'jsx', 'ts', 'tsx', 'vue', 'css', 'scss', 'html', 'php', 'py', 'java', 'c', 'cpp', 'h', 'hpp', 'sh', 'bash', 'zsh', 'go', 'rs'], true) => 'code',
			in_array($extension, ['zip', 'tar', 'gz', '7z', 'rar'], true) => 'archive',
			default => 'file',
		};
	}
}
