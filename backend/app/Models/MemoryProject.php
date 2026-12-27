<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class MemoryProject extends Model
{
    use HasUuids;

    const UPDATED_AT = null;

    protected $guarded = [];

    protected $casts = ['rights_confirmed_at' => 'datetime', 'deletion_requested_at' => 'datetime'];

    public function generations(): HasMany
    {
        return $this->hasMany(VideoGeneration::class)->orderBy('attempt_no');
    }

    public function photo(): BelongsTo
    {
        return $this->belongsTo(MediaUpload::class, 'photo_upload_id');
    }
}
