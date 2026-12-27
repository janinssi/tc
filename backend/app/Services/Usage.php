<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;

class Usage
{
    public static function for(User $user): array
    {
        $counts = DB::table('usage_entries')
            ->where('user_id', $user->id)
            ->where('created_at', '>=', now()->utc()->startOfMonth())
            ->selectRaw('credit_state, count(*) as n')
            ->groupBy('credit_state')
            ->pluck('n', 'credit_state');
        $used = (int) ($counts['used'] ?? 0);
        $reserved = (int) ($counts['reserved'] ?? 0);

        return [
            'monthly_limit' => $user->monthly_limit,
            'used' => $used,
            'reserved' => $reserved,
            'available' => max(0, $user->monthly_limit - $used - $reserved),
        ];
    }
}
