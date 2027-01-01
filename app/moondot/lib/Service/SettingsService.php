<?php

declare(strict_types=1);

// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace OCA\Moondot\Service;

use OCA\Moondot\AppInfo\Application;
use OCA\Moondot\Exception\WikiException;
use OCP\Config\IUserConfig;
use OCP\Files\Folder;
use OCP\Files\IRootFolder;
use OCP\Files\NotFoundException;
use OCP\Files\NotPermittedException;
use OCP\IL10N;

/**
 * The user's settings: the wiki root, a folder of their Files stored as its path there
 * ('/Notes/Wiki'), and the editor's layout.
 */
class SettingsService {
	public const KEY_ROOT = 'wiki_root';
	public const KEY_LAYOUT = 'editor_layout';
	/** The editor's layouts; '' is none chosen (the frontend then decides by the screen). */
	public const LAYOUTS = ['', 'editor', 'preview', 'side', 'above', 'below'];

	public function __construct(
		private IUserConfig $config,
		private IRootFolder $rootFolder,
		private IL10N $l,
	) {
	}

	/** The stored root ('' when none is set). */
	public function getRoot(string $uid): string {
		return $this->config->getValueString($uid, Application::APP_ID, self::KEY_ROOT);
	}

	/**
	 * Sets the root after checking it is a folder the user has, other than their Files' top.
	 *
	 * @return string the root as stored
	 * @throws WikiException
	 */
	public function setRoot(string $uid, string $root): string {
		$root = '/' . trim($root, '/');
		if ($root === '/') {
			throw WikiException::invalid($this->l->t('The Moondot folder cannot be the top folder of your files.'));
		}
		if (!Paths::isValid(substr($root, 1))) {
			throw WikiException::invalid($this->l->t('This is not a valid folder path.'));
		}
		try {
			$node = $this->rootFolder->getUserFolder($uid)->get($root);
		} catch (NotFoundException|NotPermittedException) {
			throw WikiException::notFound($this->l->t('The folder was not found.'));
		}
		if (!$node instanceof Folder) {
			throw WikiException::invalid($this->l->t('Choose a folder, not a file.'));
		}
		$this->config->setValueString($uid, Application::APP_ID, self::KEY_ROOT, $root);
		return $root;
	}

	public function getLayout(string $uid): string {
		$layout = $this->config->getValueString($uid, Application::APP_ID, self::KEY_LAYOUT);
		return in_array($layout, self::LAYOUTS, true) ? $layout : '';
	}

	/** @throws WikiException */
	public function checkLayout(string $layout): void {
		if (!in_array($layout, self::LAYOUTS, true)) {
			throw WikiException::invalid($this->l->t('This is not a layout of the editor.'));
		}
	}

	/** @throws WikiException */
	public function setLayout(string $uid, string $layout): void {
		$this->checkLayout($layout);
		$this->config->setValueString($uid, Application::APP_ID, self::KEY_LAYOUT, $layout);
	}
}
