<?php

declare(strict_types=1);

// SPDX-FileCopyrightText: 2026 Dawid Ciepiela
// SPDX-License-Identifier: AGPL-3.0-or-later

// nextcloud/ocp's IRootFolder extends OC\Hooks\Emitter, a server class the package lacks.
require_once __DIR__ . '/../../vendor/autoload.php';
if (!interface_exists(\OC\Hooks\Emitter::class)) {
	require_once __DIR__ . '/../../stubs/oc-hooks.phpstub';
}
