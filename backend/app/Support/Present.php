<?php

namespace App\Support;

use App\Models\MemoryProject;
use App\Models\User;
use App\Models\VideoGeneration;

/** JSON shapes shared with packages/core/src/types.ts. */
class Present
{
    public static function profile(User $u): array
    {
        return [
            'id' => $u->id,
            'email' => $u->email,
            'locale' => $u->locale,
            'monthly_limit' => $u->monthly_limit,
            'deletion_requested_at' => $u->deletion_requested_at?->toIso8601ZuluString(),
        ];
    }

    public static function generation(VideoGeneration $g): array
    {
        return [
            'id' => $g->id,
            'memory_project_id' => $g->memory_project_id,
            'attempt_no' => $g->attempt_no,
            'status' => $g->status,
            'prompt_snapshot' => $g->prompt_snapshot,
            'script_text' => $g->status === 'ready' ? $g->script_text : null,
            'duration_seconds' => $g->duration_seconds,
            'has_voice' => $g->voice_consent_id !== null,
            'selected_at' => $g->selected_at?->toIso8601ZuluString(),
            'failure_code' => $g->failure_code,
            'created_at' => $g->created_at->toIso8601ZuluString(),
        ];
    }

    public static function project(MemoryProject $p): array
    {
        $all = $p->generations;
        $latest = $all->last();
        $selected = $all->first(fn ($g) => $g->selected_at !== null);

        return [
            'id' => $p->id,
            'title' => $p->title,
            'prompt_text' => $p->prompt_text,
            'photo_url' => Media::link($p->photo->object_key),
            'voice_reference_id' => $p->voice_reference_id,
            'speaker_hint' => $p->speaker_hint,
            'attempts_used' => $all->count(),
            'attempts_remaining' => config('timecapsule.max_attempts') - $all->count(),
            'latest' => $latest ? self::generation($latest) : null,
            'selected' => $selected ? self::generation($selected) : null,
            'created_at' => $p->created_at->toIso8601ZuluString(),
        ];
    }
}
