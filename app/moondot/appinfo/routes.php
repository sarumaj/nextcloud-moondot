<?php

declare(strict_types=1);

// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

// The app's page answers its own URL and every page's deep link (/p/<wiki path>); the
// JSON API is under /api/v1, with Nextcloud's CSRF check.
return [
	'routes' => [
		['name' => 'page#index', 'url' => '/', 'verb' => 'GET'],
		['name' => 'page#index', 'url' => '/p/{path}', 'verb' => 'GET', 'requirements' => ['path' => '.+'], 'postfix' => 'deep'],

		['name' => 'api#getSettings', 'url' => '/api/v1/settings', 'verb' => 'GET'],
		['name' => 'api#setSettings', 'url' => '/api/v1/settings', 'verb' => 'PUT'],
		['name' => 'api#tree', 'url' => '/api/v1/tree', 'verb' => 'GET'],
		['name' => 'api#pages', 'url' => '/api/v1/pages', 'verb' => 'GET'],
		['name' => 'api#getPage', 'url' => '/api/v1/page', 'verb' => 'GET'],
		['name' => 'api#savePage', 'url' => '/api/v1/page', 'verb' => 'PUT'],
		['name' => 'api#createPage', 'url' => '/api/v1/page', 'verb' => 'POST'],
		['name' => 'api#createFolder', 'url' => '/api/v1/folder', 'verb' => 'POST'],
		['name' => 'api#move', 'url' => '/api/v1/move', 'verb' => 'POST'],
		['name' => 'api#copy', 'url' => '/api/v1/copy', 'verb' => 'POST'],
		['name' => 'api#delete', 'url' => '/api/v1/node', 'verb' => 'DELETE'],
		['name' => 'api#search', 'url' => '/api/v1/search', 'verb' => 'GET'],
		['name' => 'api#backlinks', 'url' => '/api/v1/backlinks', 'verb' => 'GET'],
		['name' => 'api#recent', 'url' => '/api/v1/recent', 'verb' => 'GET'],
		['name' => 'api#visit', 'url' => '/api/v1/recent', 'verb' => 'POST'],
		['name' => 'api#favorites', 'url' => '/api/v1/favorites', 'verb' => 'GET'],
	],
];
