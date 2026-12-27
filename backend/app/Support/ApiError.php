<?php

namespace App\Support;

use Exception;

/** Rendered as {"code": "..."}; the app translates the code. */
class ApiError extends Exception
{
    public function __construct(public readonly string $errorCode, public readonly int $status = 400)
    {
        parent::__construct($errorCode);
    }

    public static function throw(string $code, int $status = 400): never
    {
        throw new self($code, $status);
    }
}
