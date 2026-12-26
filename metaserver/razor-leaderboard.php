<?php
/** Read-only Razor Missions campaign leaderboard; rebuilt hourly (cron, with an on-request fallback). */
declare(strict_types=1);
require __DIR__.'/leaderboard_endpoint.php';
leaderboardEndpoint(__DIR__.'/razor_leaderboard.py', 'razor-leaderboard', 3600,
    'Razor leaderboard is temporarily unavailable.');
