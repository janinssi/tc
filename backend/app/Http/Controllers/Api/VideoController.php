<?php

namespace App\Http\Controllers\Api;

use App\Models\VideoGeneration;
use App\Support\ApiError;
use App\Support\Media;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class VideoController
{
    private function own(Request $request, string $id): VideoGeneration
    {
        return VideoGeneration::where('user_id', $request->user()->id)
            ->whereHas('project', fn ($q) => $q->whereNull('deletion_requested_at'))
            ->find($id) ?? ApiError::throw('not_found', 404);
    }

    /** The gallery query of section 06: no separate gallery table. */
    public function memories(Request $request)
    {
        $rows = DB::select(<<<'SQL'
            SELECT p.id AS memory_project_id, p.title, g.id AS video_generation_id, g.poster_key, g.selected_at
            FROM memory_projects AS p
            JOIN video_generations AS g ON g.memory_project_id = p.id AND g.user_id = p.user_id
            WHERE p.user_id = ? AND p.deletion_requested_at IS NULL
              AND g.status = 'ready' AND g.selected_at IS NOT NULL
            ORDER BY g.selected_at DESC, p.id
            SQL, [$request->user()->id]);

        return array_map(fn ($r) => [
            'memory_project_id' => $r->memory_project_id,
            'video_generation_id' => $r->video_generation_id,
            'title' => $r->title,
            'poster_url' => Media::link($r->poster_key),
            'selected_at' => Carbon::parse($r->selected_at)->toIso8601ZuluString(),
        ], $rows);
    }

    public function show(Request $request, string $id)
    {
        $g = $this->own($request, $id);
        if ($g->status !== 'ready') {
            ApiError::throw('not_ready', 409);
        }

        return [
            'url' => Media::link($g->video_key),
            'poster_url' => Media::link($g->poster_key),
            'script_text' => $g->script_text,
            'duration_seconds' => $g->duration_seconds,
            'ai_generated' => true,
            'simulated' => (bool) ($g->stage_details['simulated'] ?? false),
        ];
    }

    public function report(Request $request, string $id)
    {
        $data = $request->validate(['reason' => 'required|string|max:500']);
        $g = $this->own($request, $id);
        DB::table('content_reports')->insert(['user_id' => $g->user_id, 'video_generation_id' => $g->id, 'reason' => $data['reason'], 'created_at' => now()]);

        return response()->noContent();
    }
}
