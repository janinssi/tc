<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class MediaUpload extends Model
{
    use HasUuids;

    const UPDATED_AT = null;

    protected $guarded = [];

    protected $casts = ['verified_at' => 'datetime', 'size_bytes' => 'integer'];
}
