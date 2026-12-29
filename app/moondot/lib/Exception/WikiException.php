<?php

declare(strict_types=1);

// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace OCA\Moondot\Exception;

use OCP\AppFramework\Http;

/**
 * A request the wiki refuses, with the HTTP status the API answers and a message for the
 * user (already translated). The services throw nothing else for expected failures.
 */
class WikiException extends \Exception {
	/** @param array<string, mixed> $data further fields of the answer, e.g. the current etag */
	public function __construct(
		string $message,
		private int $status,
		private string $reason,
		private array $data = [],
	) {
		parent::__construct($message);
	}

	public static function invalid(string $message): self {
		return new self($message, Http::STATUS_BAD_REQUEST, 'invalid');
	}

	public static function forbidden(string $message): self {
		return new self($message, Http::STATUS_FORBIDDEN, 'forbidden');
	}

	public static function notFound(string $message): self {
		return new self($message, Http::STATUS_NOT_FOUND, 'not_found');
	}

	/** @param array<string, mixed> $data */
	public static function conflict(string $message, array $data = []): self {
		return new self($message, Http::STATUS_CONFLICT, 'conflict', $data);
	}

	public static function locked(string $message): self {
		return new self($message, Http::STATUS_LOCKED, 'locked');
	}

	public static function tooLarge(string $message): self {
		return new self($message, Http::STATUS_REQUEST_ENTITY_TOO_LARGE, 'too_large');
	}

	public static function unavailable(string $message): self {
		return new self($message, Http::STATUS_SERVICE_UNAVAILABLE, 'unavailable');
	}

	public static function unconfigured(string $message): self {
		return new self($message, Http::STATUS_PRECONDITION_FAILED, 'no_root');
	}

	public function getStatus(): int {
		return $this->status;
	}

	/** A word the frontend can switch on: invalid, forbidden, not_found, conflict, locked, too_large, unavailable, no_root. */
	public function getReason(): string {
		return $this->reason;
	}

	/** @return array<string, mixed> */
	public function getData(): array {
		return $this->data;
	}
}
