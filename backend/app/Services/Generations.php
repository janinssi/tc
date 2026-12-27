<?php

namespace App\Services;

use App\Models\MediaUpload;
use App\Models\MemoryProject;
use App\Models\User;
use App\Models\VideoGeneration;
use App\Services\Ai\AiProvider;
use App\Support\ApiError;
use App\Support\Consents;
use App\Support\Media;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;

/** Accepting paid work: permissions, attempt limit, request key and credit in one transaction. */
class Generations
{
    public function createProject(User $user, array $input, string $key): array
    {
        return $this->accept($user, $key, ['project', $input], function (User $user) use ($input) {
            if (empty($input['rights_confirmed'])) {
                ApiError::throw('rights_required', 422);
            }
            $this->ownUpload($user, $input['photo_upload_id'], 'photo');
            if (! empty($input['voice_reference_id'])) {
                $this->longEnough($this->ownUpload($user, $input['voice_reference_id'], 'voice_reference'));
            }
            $spoken = empty($input['prompt_upload_id']) ? null : $this->ownUpload($user, $input['prompt_upload_id'], 'spoken_prompt');

            $project = MemoryProject::create([
                'user_id' => $user->id,
                'title' => $input['title'],
                'prompt_text' => $input['prompt_text'],
                'photo_upload_id' => $input['photo_upload_id'],
                'voice_reference_id' => $input['voice_reference_id'] ?? null,
                'prompt_upload_id' => $spoken?->id,
                'prompt_transcript' => $spoken ? cache()->get("transcript:{$spoken->id}") : null,
                'speaker_hint' => $input['speaker_hint'] ?? null,
                'rights_confirmed_at' => now(),
            ]);

            return [$project, $input['prompt_text'], $input['duration_seconds'] ?? null];
        });
    }

    public function createAttempt(User $user, string $projectId, array $input, string $key): array
    {
        return $this->accept($user, $key, ['attempt', $projectId, $input], function (User $user) use ($projectId, $input) {
            $project = MemoryProject::where('user_id', $user->id)->whereNull('deletion_requested_at')->find($projectId)
                ?? ApiError::throw('not_found', 404);
            $project->update(['prompt_text' => $input['prompt_text']]);

            return [$project, $input['prompt_text'], $input['duration_seconds'] ?? null];
        });
    }

    private function accept(User $user, string $key, array $payload, callable $prepare): array
    {
        $fingerprint = hash('sha256', json_encode($this->canonical($payload), JSON_THROW_ON_ERROR));

        return DB::transaction(function () use ($user, $key, $fingerprint, $prepare) {
            // Locking the account serialises concurrent requests: one credit check at a time.
            $user = User::lockForUpdate()->findOrFail($user->id);

            $seen = VideoGeneration::where('user_id', $user->id)->where('idempotency_key', $key)->first();
            if ($seen) {
                if ($seen->request_fingerprint !== $fingerprint) {
                    ApiError::throw('idempotency_mismatch', 409);
                }

                return $this->queued($seen);
            }

            [$project, $prompt, $duration] = $prepare($user);

            $aiConsent = Consents::active($user->id, 'ai_processing') ?? ApiError::throw('consent_ai', 403);
            $voiceConsent = null;
            if ($project->voice_reference_id) {
                $voiceConsent = Consents::active($user->id, 'voice_synthesis', $project->voice_reference_id)
                    ?? ApiError::throw('consent_voice', 403);
            }
            $count = $project->generations()->count();
            if ($count >= config('timecapsule.max_attempts')) {
                ApiError::throw('attempt_limit', 409);
            }
            if ($project->generations()->whereIn('status', VideoGeneration::ACTIVE)->exists()) {
                ApiError::throw('attempt_active', 409);
            }
            if (Usage::for($user)['available'] < 1) {
                ApiError::throw('no_credits', 402);
            }

            // With a voice the length follows the speech; 12s stands in until it is measured.
            $seconds = $project->voice_reference_id ? 12 : (int) ($duration ?? 5);

            $generation = VideoGeneration::create([
                'user_id' => $user->id,
                'memory_project_id' => $project->id,
                'attempt_no' => $count + 1,
                'ai_consent_id' => $aiConsent,
                'voice_consent_id' => $voiceConsent,
                'idempotency_key' => $key,
                'request_fingerprint' => $fingerprint,
                'prompt_snapshot' => $prompt,
                'status' => 'queued',
                'duration_seconds' => $seconds,
            ]);
            DB::table('usage_entries')->insert([
                'user_id' => $user->id,
                'video_generation_id' => $generation->id,
                'reserved_usd' => $seconds * config($project->voice_reference_id ? 'timecapsule.usd_per_talking_second' : 'timecapsule.usd_per_video_second'),
                'credit_state' => 'reserved',
                'created_at' => now(),
            ]);

            return $this->queued($generation);
        });
    }

    /** Refused before a credit is used, not after the worker has started. */
    private function longEnough(MediaUpload $sample): void
    {
        $minimum = app(AiProvider::class)->minReferenceSeconds();
        if (! $minimum) {
            return;
        }
        $path = tempnam(sys_get_temp_dir(), 'tc');
        try {
            file_put_contents($path, Media::disk()->get($sample->object_key));
            // Decoding gives the length even for recordings whose header has none (browser WebM).
            $wav = Process::run([config('timecapsule.ffmpeg'), '-loglevel', 'error', '-i', $path, '-vn', '-ac', '1', '-ar', '8000', '-f', 's16le', '-']);
            if (strlen($wav->output()) / 16000 < $minimum) {
                ApiError::throw('voice_too_short', 422);
            }
        } finally {
            @unlink($path);
        }
    }

    private function ownUpload(User $user, string $id, string $kind): MediaUpload
    {
        $upload = MediaUpload::where('user_id', $user->id)->where('kind', $kind)->find($id) ?? ApiError::throw('not_found', 404);
        Media::verify($upload);

        return $upload;
    }

    private function queued(VideoGeneration $g): array
    {
        return ['memory_project_id' => $g->memory_project_id, 'video_generation_id' => $g->id, 'status' => 'queued'];
    }

    private function canonical(mixed $value): mixed
    {
        if (! is_array($value)) {
            return $value;
        }
        ksort($value);

        return array_map($this->canonical(...), $value);
    }
}
