<?php
/** Read-only DuneCity Campaign leaderboard; rebuilt hourly (cron, with an on-request fallback). */
declare(strict_types=1);
require __DIR__.'/leaderboard_endpoint.php';
leaderboardEndpoint(__DIR__.'/dunecity_leaderboard.py', 'dunecity-leaderboard', 3600,
    'DuneCity leaderboard is temporarily unavailable.');
