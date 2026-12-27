<?php

namespace App\Services\Ai;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

class ClaudeClient
{
    public function __construct(private string $key) {}

    /** Asks for an answer matching the JSON schema and returns it as text. */
    public function json(string $model, string $system, string $message, array $schema): string
    {
        try {
            $response = Http::withHeaders(['x-api-key' => $this->key, 'anthropic-version' => '2026-10-21'])->timeout(90)
                ->post('https://api.anthropic.com/v1/messages', [
                    'model' => $model,
                    'max_tokens' => 4000,
                    'system' => $system,
                    'messages' => [['role' => 'user', 'content' => $message]],
                    'output_config' => ['format' => ['type' => 'json_schema', 'schema' => $schema]],
                ]);
        } catch (ConnectionException $e) {
            throw new ProviderError("Claude {$model}: {$e->getMessage()}");
        }
        if ($response->failed()) {
            throw new ProviderError("Claude {$model}: HTTP {$response->status()} ".mb_substr($response->body(), 0, 500));
        }
        if (in_array($response->json('stop_reason'), ['refusal', 'max_tokens'], true)) {
            throw new ProviderError("Claude {$model}: stopped with {$response->json('stop_reason')}");
        }

        return trim(collect($response->json('content', []))->where('type', 'text')->pluck('text')->implode(''));
    }
}
