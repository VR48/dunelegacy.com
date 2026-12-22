<?php
/** Read-only vanilla Campaign Level 9 leaderboard; refreshed daily by cron with 24h fallback. */
declare(strict_types=1);
require __DIR__.'/leaderboard_endpoint.php';
leaderboardEndpoint(__DIR__.'/level9_leaderboard.py', 'level9-leaderboard', 86400,
    'Level 9 leaderboard is temporarily unavailable.');
