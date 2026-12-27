<?php

namespace App\Http\Controllers\Api;

use App\Models\MediaUpload;
use App\Services\Ai\AiProvider;
use App\Support\ApiError;
use App\Support\Consents;
use App\Support\Media;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class MediaController
{
    public function presign(Request $request)
    {
        $data = $request->validate(['kind' => 'required|in:photo,voice_reference,spoken_prompt', 'mime_type' => 'required|string', 'size_bytes' => 'required|integer|min:1']);
        $user = $request->user();
        Consents::active($user->id, 'storage') ?? ApiError::throw('consent_storage', 403);
        $mime = strtolower(trim(explode(';', $data['mime_type'])[0]));
        if (! in_array($mime, config("timecapsule.mimes.{$data['kind']}"), true)) {
            ApiError::throw('file_type', 422);
        }
        if ($data['size_bytes'] > config("timecapsule.limits.{$data['kind']}")) {
            ApiError::throw('file_size', 422);
        }
        $id = (string) Str::uuid7();
        $upload = MediaUpload::create([
            'id' => $id, 'user_id' => $user->id, 'kind' => $data['kind'], 'mime_type' => $mime,
            'size_bytes' => $data['size_bytes'], 'object_key' => "{$user->id}/original/{$id}",
        ]);

        return response()->json(['upload_id' => $upload->id] + Media::uploadTicket($upload), 201);
    }

    /** Local-disk stand-in for an object storage PUT. The signature in the URL is the credential. */
    public function put(Request $request, string $upload)
    {
        $record = MediaUpload::find($upload) ?? ApiError::throw('not_found', 404);
        if ($record->verified_at) {
            ApiError::throw('invalid_input', 409); // Verified files are immutable.
        }
        $body = $request->getContent();
        if (strlen($body) !== $record->size_bytes) {
            ApiError::throw('file_size', 422);
        }
        Media::disk()->put($record->object_key, $body);

        return response()->noContent();
    }

    public function get(string $path)
    {
        $key = $path;
        if (! Media::disk()->exists($key)) {
            ApiError::throw('not_found', 404);
        }
        $type = str_ends_with($key, '.mp4') ? ['Content-Type' => 'video/mp4'] : [];

        // A file response honours Range requests, which iOS video playback requires.
        return response()->file(Media::disk()->path($key), $type + ['Cache-Control' => 'private, max-age=600']);
    }

    public function transcription(Request $request, string $id, AiProvider $ai)
    {
        $user = $request->user();
        $upload = MediaUpload::where('user_id', $user->id)->where('kind', 'spoken_prompt')->find($id) ?? ApiError::throw('not_found', 404);
        Consents::active($user->id, 'ai_processing') ?? ApiError::throw('consent_ai', 403);
        Media::verify($upload);
        $path = tempnam(sys_get_temp_dir(), 'tc');
        try {
            file_put_contents($path, Media::disk()->get($upload->object_key));
            $transcript = $ai->transcribe($path, $user->locale);
        } finally {
            @unlink($path);
        }
        cache()->put("transcript:{$upload->id}", $transcript, now()->addDay());

        return ['transcript' => $transcript, 'simulated' => $ai->simulated()];
    }
}
