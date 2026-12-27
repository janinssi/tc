<?php

namespace App\Console\Commands;

use App\Models\MediaUpload;
use App\Models\MemoryProject;
use App\Models\VideoGeneration;
use App\Services\Worker;
use App\Support\Purge;
use Illuminate\Console\Command;

class Cleanup extends Command
{
    protected $signature = 'timecapsule:cleanup';

    protected $description = 'Recover stalled attempts, finish deletions and remove unused temporary uploads';

    public function handle(): int
    {
        // No provider request ids exist yet to reconcile with, so a stalled attempt is failed and refunded.
        VideoGeneration::whereIn('status', ['preparing', 'submitted', 'reconciling', 'ingesting'])
            ->where('updated_at', '<', now()->subMinutes(config('timecapsule.stale_after_minutes')))
            ->pluck('id')->each(fn ($id) => Worker::fail($id, 'stalled'));

        MemoryProject::whereNotNull('deletion_requested_at')->get()->each(Purge::project(...));

        // Saved memories keep their files: only uploads that no project references are removed.
        MediaUpload::where('created_at', '<', now()->subDay())->get()->each(Purge::uploadIfUnused(...));

        return self::SUCCESS;
    }
}
