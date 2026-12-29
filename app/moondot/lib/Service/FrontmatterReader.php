<?php

declare(strict_types=1);

// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace OCA\Moondot\Service;

/**
 * Reads a page's tags and aliases from its frontmatter, for the search. Not a YAML parser:
 * it knows the forms Obsidian and people write for these keys (a block list, a flow list, a
 * string) and ignores everything else. It never writes; the frontend writes properties.
 */
final class FrontmatterReader {
	/** Bounds on what is read: the frontmatter's bytes, values per key, a value's bytes. */
	private const MAX_YAML = 64 * 1024;
	private const MAX_VALUES = 500;
	private const MAX_VALUE_LENGTH = 200;

	/**
	 * The page's tags and aliases, and the byte where its body starts (0 without frontmatter).
	 *
	 * @return array{tags: list<string>, aliases: list<string>, bodyOffset: int}
	 */
	public static function read(string $content): array {
		$result = ['tags' => [], 'aliases' => [], 'bodyOffset' => 0];
		$block = self::block($content);
		if ($block === null) {
			return $result;
		}
		[$yaml, $offset] = $block;
		$result['bodyOffset'] = $offset;
		$yaml = substr($yaml, 0, self::MAX_YAML);
		$lines = preg_split('/\r?\n/', $yaml) ?: [];
		/** @var array{tags: array<string, true>, aliases: array<string, true>} $seen */
		$seen = ['tags' => [], 'aliases' => []];
		$count = count($lines);
		for ($i = 0; $i < $count; $i++) {
			if (preg_match('/^(tags|tag|aliases|alias)\s*:(.*)$/', $lines[$i], $m) !== 1) {
				continue;
			}
			$key = str_starts_with($m[1], 'tag') ? 'tags' : 'aliases';
			$rest = self::stripComment(trim($m[2]));
			$values = [];
			if (preg_match('/^[|>]/', $rest) === 1) {
				// A literal or folded block: text, not a list; skip its lines.
				while ($i + 1 < $count && ($lines[$i + 1] === '' || preg_match('/^\s/', $lines[$i + 1]) === 1)) {
					$i++;
				}
			} elseif ($rest === '') {
				while ($i + 1 < $count && ($lines[$i + 1] === '' || preg_match('/^[\s-]/', $lines[$i + 1]) === 1)) {
					$i++;
					if (preg_match('/^\s*-\s+(.*)$/', $lines[$i], $item) === 1 || preg_match('/^\s*-$/', $lines[$i], $item) === 1) {
						$values[] = self::scalar(self::stripComment(trim($item[1] ?? '')));
					}
				}
			} elseif (str_starts_with($rest, '[')) {
				$values = array_map(self::scalar(...), self::splitFlow(trim($rest, '[] ')));
			} else {
				$string = self::scalar($rest);
				$values = $key === 'tags' ? (preg_split('/[\s,]+/', $string) ?: []) : array_map('trim', explode(',', $string));
			}
			foreach ($values as $value) {
				$value = $key === 'tags' ? ltrim($value, '#') : $value;
				if ($value === '' || strlen($value) > self::MAX_VALUE_LENGTH || isset($seen[$key][$value]) || count($seen[$key]) >= self::MAX_VALUES) {
					continue;
				}
				$seen[$key][$value] = true;
				$result[$key][] = $value;
			}
		}
		return $result;
	}

	/**
	 * The YAML between the opening '---' (the first line) and the next '---' or '...' line,
	 * and the byte offset after the closing line.
	 *
	 * @return array{0: string, 1: int}|null
	 */
	public static function block(string $content): ?array {
		if (preg_match('/\A---[ \t]*\r?\n/', $content, $open) !== 1) {
			return null;
		}
		$start = strlen($open[0]);
		if (preg_match('/^(---|\.\.\.)[ \t]*(\r?\n|\z)/m', $content, $close, PREG_OFFSET_CAPTURE, $start) !== 1) {
			return null;
		}
		$end = $close[0][1];
		// The closing fence must start a line of its own (preg's ^ with /m also matches at $start).
		$yaml = $end > $start ? substr($content, $start, $end - $start) : '';
		return [$yaml, $end + strlen($close[0][0])];
	}

	/** The value without a trailing comment: ' #' outside quotes (YAML's rule). */
	private static function stripComment(string $value): string {
		$quote = '';
		$length = strlen($value);
		for ($i = 0; $i < $length; $i++) {
			$c = $value[$i];
			if ($quote !== '') {
				if ($c === '\\' && $quote === '"') {
					$i++;
				} elseif ($c === $quote) {
					$quote = '';
				}
			} elseif ($c === '"' || $c === "'") {
				$quote = $c;
			} elseif ($c === '#' && ($i === 0 || $value[$i - 1] === ' ' || $value[$i - 1] === "\t")) {
				return rtrim(substr($value, 0, $i));
			}
		}
		return $value;
	}

	private static function scalar(string $value): string {
		$value = trim($value);
		$length = strlen($value);
		if ($length >= 2 && $value[0] === "'" && $value[$length - 1] === "'") {
			return str_replace("''", "'", substr($value, 1, -1));
		}
		if ($length >= 2 && $value[0] === '"' && $value[$length - 1] === '"') {
			$decoded = json_decode($value);
			return is_string($decoded) ? $decoded : substr($value, 1, -1);
		}
		return $value;
	}

	/** @return list<string> the items of a flow list's inside, commas in quotes kept */
	private static function splitFlow(string $inside): array {
		if ($inside === '') {
			return [];
		}
		preg_match_all('/\s*("(?:[^"\\\\]|\\\\.)*"|\'(?:[^\']|\'\')*\'|[^,]*)\s*(?:,|$)/', $inside, $m);
		return array_values(array_filter(array_map('trim', $m[1]), static fn (string $s) => $s !== ''));
	}
}
