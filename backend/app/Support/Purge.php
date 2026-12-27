<?php

namespace App\Support;

use App\Models\MediaUpload;
use App\Models\MemoryProject;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class Purge
{
    /** Removes a project that is already marked for deletion, with any files nothing else uses. */
    public static function project(MemoryProject $project): void
    {
        $uploadIds = array_filter([$project->photo_upload_id, $project->voice_reference_id, $project->prompt_upload_id]);
        foreach ($project->generations()->get() as $g) {
            Media::disk()->deleteDirectory("{$g->user_id}/generations/{$g->id}");
        }
        $project->delete();
        foreach (MediaUpload::whereIn('id', $uploadIds)->get() as $upload) {
            self::uploadIfUnused($upload);
        }
    }

    public static function uploadIfUnused(MediaUpload $upload): void
    {
        $used = DB::table('memory_projects')
            ->where('photo_upload_id', $upload->id)
            ->orWhere('voice_reference_id', $upload->id)
            ->orWhere('prompt_upload_id', $upload->id)
            ->exists();
        if (! $used) {
            Media::disk()->delete($upload->object_key);
            $upload->delete();
        }
    }

    public static function account(User $user): void
    {
        Media::disk()->deleteDirectory($user->id);
        DB::transaction(function () use ($user) {
            $user->tokens()->delete();
            DB::table('password_reset_tokens')->where('email', $user->email)->delete();
            // Projects first: they reference uploads without cascading.
            DB::table('memory_projects')->where('user_id', $user->id)->delete();
            $user->delete();
        });
    }
}
