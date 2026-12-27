<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class VideoGeneration extends Model
{
    use HasUuids;

    public const ACTIVE = ['queued', 'preparing', 'submitted', 'reconciling', 'ingesting'];

    protected $guarded = [];

    protected $casts = ['selected_at' => 'datetime', 'stage_details' => 'array', 'attempt_no' => 'integer', 'duration_seconds' => 'integer'];

    public function project(): BelongsTo
    {
        return $this->belongsTo(MemoryProject::class, 'memory_project_id');
    }
}
