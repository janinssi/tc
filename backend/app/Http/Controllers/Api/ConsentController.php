<?php

namespace App\Http\Controllers\Api;

use App\Models\MediaUpload;
use App\Support\ApiError;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class ConsentController
{
    private function present(object $e): array
    {
        return array_filter([
            'id' => (int) $e->id,
            'purpose' => $e->purpose,
            'decision' => $e->decision,
            'policy_version' => $e->policy_version,
            'occurred_at' => Carbon::parse($e->occurred_at)->toIso8601ZuluString(),
            'media_upload_id' => $e->media_upload_id,
        ], fn ($v) => $v !== null);
    }

    public function index(Request $request)
    {
        return DB::table('consent_events')->where('user_id', $request->user()->id)->orderBy('id')->get()->map($this->present(...));
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'purpose' => 'required|in:storage,ai_processing,voice_synthesis',
            'decision' => 'required|in:grant,withdraw',
            'media_upload_id' => 'sometimes|nullable|uuid',
        ]);
        $userId = $request->user()->id;
        $sample = $data['media_upload_id'] ?? null;
        if ($data['purpose'] === 'voice_synthesis' && $data['decision'] === 'grant') {
            // A voice grant must name the caller's own sample.
            if (! $sample || ! MediaUpload::where('user_id', $userId)->where('kind', 'voice_reference')->whereKey($sample)->exists()) {
                ApiError::throw('invalid_input', 422);
            }
        }
        $id = DB::table('consent_events')->insertGetId([
            'user_id' => $userId, 'purpose' => $data['purpose'], 'decision' => $data['decision'],
            'media_upload_id' => $sample, 'policy_version' => config('timecapsule.policy_version'), 'occurred_at' => now(),
        ]);

        return response()->json($this->present(DB::table('consent_events')->find($id)), 201);
    }
}
