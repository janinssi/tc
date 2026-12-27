<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, HasUuids, Notifiable;

    protected $fillable = ['email', 'password', 'locale', 'monthly_limit'];

    protected $hidden = ['password'];

    protected $casts = ['password' => 'hashed', 'deletion_requested_at' => 'datetime'];

    /** There is no remember_token column: mobile clients use bearer tokens. */
    public function getRememberTokenName(): string
    {
        return '';
    }
}
