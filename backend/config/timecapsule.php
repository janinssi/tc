<?php

return [
    'ai_provider' => env('TIMECAPSULE_AI_PROVIDER', 'fake'),
    'disk' => env('TIMECAPSULE_DISK', 'local'),
    'monthly_credits' => (int) env('TIMECAPSULE_MONTHLY_CREDITS', 10),
    'max_attempts' => 5,
    'policy_version' => '1.0',
    'usd_per_video_second' => 0.04,
    'usd_per_talking_second' => (float) env('TIMECAPSULE_USD_PER_TALKING_SECOND', 0.08),
    // Real AI (TIMECAPSULE_AI_PROVIDER=live). Keys stay on the server.
    'keys' => ['anthropic' => env('ANTHROPIC_API_KEY'), 'gemini' => env('GEMINI_API_KEY'), 'fal' => env('FAL_KEY')],
    'models' => [
        'transcribe' => env('TIMECAPSULE_TRANSCRIBE_MODEL') ?: 'gemini-transcribe-1',
        // Writes the script when ANTHROPIC_API_KEY is set; otherwise the Gemini model below does.
        'claude' => env('TIMECAPSULE_CLAUDE_MODEL') ?: 'claude-sonnet-5-6',
        'script' => env('TIMECAPSULE_SCRIPT_MODEL') ?: 'gemini-3.8-flash',
        'clone' => 'fal-ai/minimax/voice-clone',
        'speech' => 'fal-ai/minimax/speech-02-hd',
        'video' => env('TIMECAPSULE_VIDEO_MODEL') ?: 'minimax/h3-max-turbo/image-to-video',
        // Used when there is speech. "none" makes the video model above take the audio instead.
        'lipsync' => env('TIMECAPSULE_LIPSYNC_MODEL') === 'none' ? '' : (env('TIMECAPSULE_LIPSYNC_MODEL') ?: 'minimax/h3-max/lip-sync/image-to-video'),
        'resolution' => env('TIMECAPSULE_RESOLUTION') ?: '768P',
    ],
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
