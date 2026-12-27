<?php

return [
    'ai_provider' => env('TIMECAPSULE_AI_PROVIDER', 'fake'),
    'disk' => env('TIMECAPSULE_DISK', 'local'),
    'monthly_credits' => (int) env('TIMECAPSULE_MONTHLY_CREDITS', 10),
    'max_attempts' => 5,
    'policy_version' => '1.0',
    'usd_per_video_second' => 0.04,
    'ffmpeg' => env('FFMPEG_BINARY', 'ffmpeg'),
    'ffprobe' => env('FFPROBE_BINARY', 'ffprobe'),
    'font' => env('TIMECAPSULE_FONT', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'),
    'stale_after_minutes' => 15,
    'limits' => [
        'photo' => 10 * 1024 * 1024,
        'voice_reference' => 20 * 1024 * 1024,
        'spoken_prompt' => 10 * 1024 * 1024,
    ],
    'mimes' => [
        'photo' => ['image/jpeg', 'image/png', 'image/webp'],
        'voice_reference' => ['audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/webm'],
        'spoken_prompt' => ['audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/webm'],
    ],
];
