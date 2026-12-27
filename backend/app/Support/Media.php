<?php

namespace App\Support;

use App\Models\MediaUpload;
use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;

/** Private files. Clients only ever get links that expire. */
class Media
{
    public static function disk(): Filesystem
    {
        return Storage::disk(config('timecapsule.disk'));
    }

    private static function isS3(): bool
    {
        return config('filesystems.disks.'.config('timecapsule.disk').'.driver') === 's3';
    }

    /** @return array{url: string, headers: array<string, string>} */
    public static function uploadTicket(MediaUpload $upload): array
    {
        $expires = now()->addMinutes(15);
        if (self::isS3()) {
            ['url' => $url, 'headers' => $headers] = self::disk()->temporaryUploadUrl($upload->object_key, $expires, ['ContentType' => $upload->mime_type]);
            unset($headers['Host']);

            return ['url' => $url, 'headers' => array_map(fn ($h) => is_array($h) ? $h[0] : $h, $headers)];
        }

        return ['url' => URL::temporarySignedRoute('media.put', $expires, ['upload' => $upload->id]), 'headers' => []];
    }

    public static function link(string $key): string
    {
        $expires = now()->addMinutes(30);

        return self::isS3()
            ? self::disk()->temporaryUrl($key, $expires)
            : URL::temporarySignedRoute('media.get', $expires, ['path' => $key]);
    }

    /** Checks the stored bytes against what was declared, whichever way they arrived. */
    public static function verify(MediaUpload $upload): void
    {
        if ($upload->verified_at) {
            return;
        }
        $disk = self::disk();
        if (! $disk->exists($upload->object_key)) {
            ApiError::throw('invalid_input', 422);
        }
        if ($disk->size($upload->object_key) !== $upload->size_bytes) {
            ApiError::throw('file_size', 422);
        }
        $stream = $disk->readStream($upload->object_key);
        $head = fread($stream, 65536) ?: '';
        fclose($stream);
        $mime = (new \finfo(FILEINFO_MIME_TYPE))->buffer($head) ?: '';
        // Phone recorders write MPEG-4 and WebM containers that are detected as video/*.
        $ok = $upload->kind === 'photo'
            ? $mime === $upload->mime_type
            : str_starts_with($mime, 'audio/') || in_array($mime, ['video/mp4', 'video/webm', 'video/3gpp'], true);
        if (! $ok) {
            ApiError::throw('file_type', 422);
        }
        $upload->forceFill(['verified_at' => now()])->save();
    }
}
