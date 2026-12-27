<?php

namespace App\Services;

use App\Models\MediaUpload;
use App\Models\VideoGeneration;
use App\Services\Ai\AiProvider;
use App\Support\ApiError;
use App\Support\Consents;
use App\Support\Media;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Str;
use Throwable;

/** Section 07: claim one queued attempt from PostgreSQL and turn it into a private preview. */
class Worker
{
    public function __construct(private AiProvider $ai) {}

    public function runOne(): bool
    {
        $generation = $this->claim();
        if (! $generation) {
            return false;
        }
        $dir = sys_get_temp_dir().'/tc-'.Str::uuid();
        File::makeDirectory($dir);
        try {
            $this->process($generation, $dir);
        } catch (Throwable $e) {
            Log::error('Generation failed', ['generation' => $generation->id, 'error' => $e->getMessage()]);
            self::fail($generation->id, $e instanceof ApiError ? $e->errorCode : 'processing_error');
            // Keep the provider request ids of failed attempts too: they may have been billed.
            VideoGeneration::where('id', $generation->id)->update(['stage_details' => json_encode($this->details())]);
        } finally {
            File::deleteDirectory($dir);
        }

        return true;
    }

    /** SKIP LOCKED lets several workers run without taking the same attempt. */
    public function claim(): ?VideoGeneration
    {
        $rows = DB::select(<<<'SQL'
            UPDATE video_generations SET status = 'preparing', updated_at = now()
            WHERE id = (SELECT id FROM video_generations WHERE status = 'queued'
                        ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1)
            RETURNING id
            SQL);

        return $rows ? VideoGeneration::find($rows[0]->id) : null;
    }

    private function process(VideoGeneration $g, string $dir): void
    {
        $project = $g->project;
        $locale = DB::table('users')->where('id', $g->user_id)->value('locale');
        $this->requireConsent($g, 'ai_processing');

        $photo = $this->fetch($project->photo_upload_id, "{$dir}/original");
        $prepared = "{$dir}/photo.jpg";
        $this->preparePhoto($photo, $prepared);

        if (! $this->advance($g, 'preparing', 'submitted')) {
            return;
        }
        $plan = $this->ai->plan($g->prompt_snapshot, $locale);
        $script = null;
        $speech = null;
        if ($project->voice_reference_id) {
            $speech = $this->speak($g, $project->voice_reference_id, $plan['script'], $dir);
            $script = $speech ? $plan['script'] : null;
        }
        // The video lasts as long as the speech, when there is speech.
        $seconds = $speech ? (int) ceil($this->duration($speech)) : $g->duration_seconds;
        $video = "{$dir}/video.mp4";
        // Checked again immediately before the photo leaves for the video service.
        $this->requireConsent($g, 'ai_processing');
        $this->ai->animate($prepared, $plan['motion'], $speech, $seconds, $video);

        if (! $this->advance($g, 'submitted', 'ingesting')) {
            return;
        }
        $measured = (int) round($this->duration($video));
        $poster = "{$dir}/poster.jpg";
        Process::run([config('timecapsule.ffmpeg'), '-y', '-loglevel', 'error', '-i', $video, '-frames:v', '1', $poster])->throw();

        $base = "{$g->user_id}/generations/{$g->id}";
        $keys = ['video_key' => "{$base}/video.mp4", 'poster_key' => "{$base}/poster.jpg"];
        $this->store($video, $keys['video_key']);
        $this->store($poster, $keys['poster_key']);
        if ($speech) {
            $keys['speech_key'] = "{$base}/speech.mp3";
            $this->store($speech, $keys['speech_key']);
        }

        $done = DB::transaction(function () use ($g, $keys, $script, $measured) {
            $updated = VideoGeneration::where('id', $g->id)->where('status', 'ingesting')->update($keys + [
                'status' => 'ready',
                'script_text' => $script,
                'duration_seconds' => $measured,
                'stage_details' => json_encode($this->details()),
                'updated_at' => now(),
            ]);
            if ($updated) {
                DB::table('usage_entries')->where('video_generation_id', $g->id)
                    ->update(['credit_state' => 'used', 'billed_usd' => $this->ai->simulated() ? 0 : null]);
            }

            return $updated;
        });
        if (! $done) {
            Media::disk()->deleteDirectory($base); // Deleted while we worked.
        }
    }

    /** Returns the path of the new speech, or null when the provider makes no voice. */
    private function speak(VideoGeneration $g, string $uploadId, string $script, string $dir): ?string
    {
        // Checked again immediately before the voice is used.
        $this->requireConsent($g, 'voice_synthesis', $uploadId);
        $upload = MediaUpload::findOrFail($uploadId);
        $voiceId = $upload->provider_voice_id
            ?? $this->ai->cloneVoice($this->fetch($uploadId, "{$dir}/reference"));
        if (! $voiceId) {
            return null;
        }
        $speech = "{$dir}/speech.mp3";
        $this->ai->synthesizeSpeech($script, $voiceId, $speech);
        // Saved only after speech worked: an unused cloned voice expires at the provider.
        $upload->update(['provider_voice_id' => $voiceId]);

        return $speech;
    }

    public static function fail(string $generationId, string $code): void
    {
        DB::transaction(function () use ($generationId, $code) {
            $updated = VideoGeneration::where('id', $generationId)->whereIn('status', VideoGeneration::ACTIVE)
                ->update(['status' => 'failed', 'failure_code' => $code, 'updated_at' => now()]);
            if ($updated) {
                DB::table('usage_entries')->where('video_generation_id', $generationId)->update(['credit_state' => 'released']);
            }
        });
    }

    private function details(): array
    {
        return ['provider' => class_basename($this->ai), 'simulated' => $this->ai->simulated(), 'requests' => $this->ai->takeRequestLog()];
    }

    private function advance(VideoGeneration $g, string $from, string $to): bool
    {
        return (bool) VideoGeneration::where('id', $g->id)->where('status', $from)->update(['status' => $to, 'updated_at' => now()]);
    }

    private function requireConsent(VideoGeneration $g, string $purpose, ?string $uploadId = null): void
    {
        if (! Consents::active($g->user_id, $purpose, $uploadId)) {
            ApiError::throw($purpose === 'ai_processing' ? 'consent_ai' : 'consent_voice', 403);
        }
    }

    private function fetch(string $uploadId, string $to): string
    {
        $stream = Media::disk()->readStream(MediaUpload::findOrFail($uploadId)->object_key);
        file_put_contents($to, $stream);
        fclose($stream);

        return $to;
    }

    private function store(string $path, string $key): void
    {
        $stream = fopen($path, 'r');
        Media::disk()->put($key, $stream);
        if (is_resource($stream)) {
            fclose($stream);
        }
    }

    /** Upright, at most 1600px, and re-encoded so no metadata (location included) goes to AI. */
    private function preparePhoto(string $from, string $to): void
    {
        $image = @imagecreatefromstring(file_get_contents($from));
        if (! $image) {
            ApiError::throw('file_type', 422);
        }
        $orientation = @exif_read_data($from)['Orientation'] ?? 1;
        if (in_array($orientation, [2, 4, 5, 7], true)) {
            imageflip($image, IMG_FLIP_HORIZONTAL);
        }
        $angle = match ((int) $orientation) {
            3, 4 => 180, 6, 7 => 270, 5, 8 => 90, default => 0,
        };
        if ($angle) {
            $image = imagerotate($image, $angle, 0);
        }
        if (max(imagesx($image), imagesy($image)) > 1600) {
            $landscape = imagesx($image) >= imagesy($image);
            $image = imagescale($image, $landscape ? 1600 : (int) (1600 * imagesx($image) / imagesy($image)), $landscape ? -1 : 1600);
        }
        imagejpeg($image, $to, 90);
    }

    private function duration(string $path): float
    {
        $result = Process::run([config('timecapsule.ffprobe'), '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', $path])->throw();

        return (float) trim($result->output());
    }
}
