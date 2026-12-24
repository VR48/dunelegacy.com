<?php
/** Read-only Popular Custom Maps report; rebuilt hourly (cron, with an on-request fallback). */
declare(strict_types=1);
require __DIR__.'/leaderboard_endpoint.php';
leaderboardEndpoint(__DIR__.'/popular_maps.py', 'popular-maps', 3600,
    'Popular custom maps data is temporarily unavailable.');
