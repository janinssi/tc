<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;

class Consents
{
    /**
     * The id of the grant currently in force, or null. A voice grant covers only the sample it
     * names; a withdrawal without a sample covers every sample.
     */
    public static function active(string $userId, string $purpose, ?string $uploadId = null): ?int
    {
        $last = DB::table('consent_events')
            ->where('user_id', $userId)
            ->where('purpose', $purpose)
            ->when($uploadId, fn ($q) => $q->where(fn ($w) => $w
                ->where('media_upload_id', $uploadId)
                ->orWhere(fn ($all) => $all->whereNull('media_upload_id')->where('decision', 'withdraw'))))
            ->orderByDesc('id')
            ->first();

        return $last && $last->decision === 'grant' ? (int) $last->id : null;
    }
}
