<?php

namespace App\Services\Ai;

use App\Support\ApiError;

/** The app only sees "provider_error"; the detail goes to the server log. */
class ProviderError extends ApiError
{
    public function __construct(public readonly string $detail)
    {
        parent::__construct('provider_error', 502);
        $this->message = $detail;
    }
}
