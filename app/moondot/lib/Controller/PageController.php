<?php

declare(strict_types=1);

// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace OCA\Moondot\Controller;

use OCA\Moondot\AppInfo\Application;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\TemplateResponse;
use OCP\IRequest;
use OCP\Util;

/** The app's single page; the frontend's router shows the page a deep link names. */
class PageController extends Controller {
	public function __construct(IRequest $request) {
		parent::__construct(Application::APP_ID, $request);
	}

	#[NoAdminRequired]
	#[NoCSRFRequired]
	public function index(string $path = ''): TemplateResponse {
		Util::addScript(Application::APP_ID, 'moondot-main');
		Util::addStyle(Application::APP_ID, 'moondot-main');
		return new TemplateResponse(Application::APP_ID, 'main');
	}
}
