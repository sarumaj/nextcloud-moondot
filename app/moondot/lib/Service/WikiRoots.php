<?php

declare(strict_types=1);

// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace OCA\Moondot\Service;

use OCA\Moondot\Exception\WikiException;
use OCP\Files\Folder;
use OCP\Files\IRootFolder;
use OCP\Files\NotFoundException;
use OCP\Files\NotPermittedException;
use OCP\IL10N;

/** Opens a user's wiki root. */
class WikiRoots {
	public function __construct(
		private SettingsService $settings,
		private IRootFolder $rootFolder,
		private IL10N $l,
	) {
	}

	/** @throws WikiException no_root when none is set, not_found when it is gone */
	public function open(string $uid): Wiki {
		$root = $this->settings->getRoot($uid);
		if ($root === '') {
			throw WikiException::unconfigured($this->l->t('No Moondot folder is chosen yet.'));
		}
		try {
			$node = $this->rootFolder->getUserFolder($uid)->get($root);
		} catch (NotFoundException|NotPermittedException) {
			throw WikiException::notFound($this->l->t('The Moondot folder "%s" was not found. Choose it again.', [$root]));
		}
		if (!$node instanceof Folder) {
			throw WikiException::notFound($this->l->t('The Moondot folder "%s" was not found. Choose it again.', [$root]));
		}
		return new Wiki($node, $this->l);
	}
}
