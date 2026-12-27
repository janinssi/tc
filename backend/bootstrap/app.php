<?php

use App\Support\ApiError;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\Request;
use Illuminate\Routing\Exceptions\InvalidSignatureException;
use Illuminate\Validation\ValidationException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->redirectGuestsTo(fn () => null);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(fn (Request $r) => $r->is('api/*'));
        $exceptions->dontReport(ApiError::class);
        $error = fn (string $code, int $status) => response()->json(['code' => $code], $status);
        $exceptions->render(fn (ApiError $e) => $error($e->errorCode, $e->status));
        $exceptions->render(fn (ValidationException $e) => $error('invalid_input', 422));
        $exceptions->render(fn (AuthenticationException $e) => $error('unauthenticated', 401));
        $exceptions->render(fn (InvalidSignatureException $e) => $error('not_found', 403));
        $exceptions->render(fn (ThrottleRequestsException $e) => $error('server', 429));
    })->create();
