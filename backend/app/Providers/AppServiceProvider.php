<?php

namespace App\Providers;

use App\Services\Ai\AiProvider;
use App\Services\Ai\ClaudeClient;
use App\Services\Ai\FakeAiProvider;
use App\Services\Ai\FalClient;
use App\Services\Ai\GeminiClient;
use App\Services\Ai\LiveAiProvider;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Support\ServiceProvider;
use RuntimeException;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->bind(AiProvider::class, fn () => match (config('timecapsule.ai_provider')) {
            'live' => $this->live(),
            'fake' => $this->app->isProduction()
                ? throw new RuntimeException('The fake AI provider must not run in production.')
                : new FakeAiProvider,
            default => throw new RuntimeException('TIMECAPSULE_AI_PROVIDER must be "fake" or "live".'),
        });
    }

    private function live(): LiveAiProvider
    {
        $keys = config('timecapsule.keys');
        if (! $keys['fal'] || (! $keys['anthropic'] && ! $keys['gemini'])) {
            throw new RuntimeException('Real AI needs FAL_KEY, and ANTHROPIC_API_KEY or GEMINI_API_KEY.');
        }

        return new LiveAiProvider(
            $keys['gemini'] ? new GeminiClient($keys['gemini']) : null,
            $keys['anthropic'] ? new ClaudeClient($keys['anthropic']) : null,
            new FalClient($keys['fal']),
            config('timecapsule.models'),
        );
    }

    public function boot(): void
    {
        ResetPassword::createUrlUsing(fn ($user, string $token) => 'timecapsule://reset-password?'.http_build_query(['token' => $token, 'email' => $user->email]));
    }
}
