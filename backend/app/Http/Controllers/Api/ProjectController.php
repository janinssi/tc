<?php

namespace App\Http\Controllers\Api;

use App\Models\MemoryProject;
use App\Models\VideoGeneration;
use App\Services\Generations;
use App\Support\ApiError;
use App\Support\Present;
use App\Support\Purge;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ProjectController
{
    public function __construct(private Generations $generations) {}

    private function own(Request $request, string $id): MemoryProject
    {
        return MemoryProject::where('user_id', $request->user()->id)->whereNull('deletion_requested_at')->find($id)
            ?? ApiError::throw('not_found', 404);
    }

    private function key(Request $request): string
    {
        $key = (string) $request->header('Idempotency-Key');

        return preg_match('/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i', $key) ? strtolower($key) : ApiError::throw('invalid_input', 422);
    }

    public function index(Request $request)
    {
        return MemoryProject::with(['generations', 'photo'])
            ->where('user_id', $request->user()->id)->whereNull('deletion_requested_at')
            ->orderByDesc('created_at')->get()->map(Present::project(...));
    }

    public function store(Request $request)
    {
        $input = $request->validate([
            'title' => 'required|string|max:80',
            'prompt_text' => 'required|string|max:300',
            'photo_upload_id' => 'required|uuid',
            'voice_reference_id' => 'sometimes|nullable|uuid',
            'prompt_upload_id' => 'sometimes|nullable|uuid',
            'rights_confirmed' => 'required|boolean',
            'duration_seconds' => 'sometimes|nullable|integer|in:5,8,10',
            'speaker_hint' => 'sometimes|nullable|string|max:80',
        ]);

        return response()->json($this->generations->createProject($request->user(), $input, $this->key($request)), 202);
    }

    public function show(Request $request, string $id)
    {
        return Present::project($this->own($request, $id));
    }

    public function update(Request $request, string $id)
    {
        $project = $this->own($request, $id);
        $project->update($request->validate(['title' => 'sometimes|string|max:80', 'prompt_text' => 'sometimes|string|max:300']));

        return Present::project($project);
    }

    public function destroy(Request $request, string $id)
    {
        $project = $this->own($request, $id);
        DB::transaction(function () use ($project) {
            $project->update(['deletion_requested_at' => now()]);
            foreach ($project->generations()->whereIn('status', VideoGeneration::ACTIVE)->pluck('id') as $active) {
                VideoGeneration::where('id', $active)->update(['status' => 'cancelled']);
                DB::table('usage_entries')->where('video_generation_id', $active)->update(['credit_state' => 'released']);
            }
        });
        Purge::project($project); // The scheduler retries this if it is interrupted.

        return response()->noContent();
    }

    public function attempts(Request $request, string $id)
    {
        return $this->own($request, $id)->generations->map(Present::generation(...));
    }

    public function storeAttempt(Request $request, string $id)
    {
        $input = $request->validate(['prompt_text' => 'required|string|max:300', 'duration_seconds' => 'sometimes|nullable|integer|in:5,8,10']);
        $this->own($request, $id);

        return response()->json($this->generations->createAttempt($request->user(), $id, $input, $this->key($request)), 202);
    }

    public function select(Request $request, string $id)
    {
        $data = $request->validate(['video_generation_id' => 'required|uuid']);
        DB::transaction(function () use ($request, $id, $data) {
            $this->own($request, $id);
            MemoryProject::whereKey($id)->lockForUpdate()->first();
            $target = VideoGeneration::where('memory_project_id', $id)->find($data['video_generation_id']) ?? ApiError::throw('not_found', 404);
            if ($target->status !== 'ready') {
                ApiError::throw('not_ready', 409);
            }
            if (! $target->selected_at) {
                VideoGeneration::where('memory_project_id', $id)->whereNotNull('selected_at')->update(['selected_at' => null]);
                $target->update(['selected_at' => now()]);
            }
        });

        return response()->noContent();
    }
}
