<?php

namespace App\Providers;

use App\Services\Ai\AiProvider;
use App\Services\Ai\FakeAiProvider;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Support\ServiceProvider;
use RuntimeException;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->bind(AiProvider::class, function () {
            if (config('timecapsule.ai_provider') !== 'fake') {
                throw new RuntimeException('No real AI provider is implemented yet.');
            }
            if ($this->app->isProduction()) {
                throw new RuntimeException('The fake AI provider must not run in production.');
            }

            return new FakeAiProvider;
        });
    }

    public function boot(): void
    {
        ResetPassword::createUrlUsing(fn ($user, string $token) => 'timecapsule://reset-password?'.http_build_query(['token' => $token, 'email' => $user->email]));
    }
}
