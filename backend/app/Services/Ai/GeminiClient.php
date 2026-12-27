<?php

namespace App\Services\Ai;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

class GeminiClient
{
    public function __construct(private string $key) {}

    /** Calls generateContent and returns the answer text. */
    public function generate(string $model, array $body): string
    {
        try {
            $response = Http::withHeaders(['x-goog-api-key' => $this->key])->timeout(90)
                ->post("https://generativelanguage.googleapis.com/v1beta/models/{$model}:generateContent", $body);
        } catch (ConnectionException $e) {
            throw new ProviderError("Gemini {$model}: {$e->getMessage()}");
        }
        if ($response->failed()) {
            throw new ProviderError("Gemini {$model}: HTTP {$response->status()} ".mb_substr($response->body(), 0, 500));
        }
        $text = collect($response->json('candidates.0.content.parts', []))
            ->reject(fn ($part) => ! empty($part['thought']))->pluck('text')->implode('');

        return trim($text) !== '' ? trim($text) : throw new ProviderError("Gemini {$model}: empty answer");
    }
}
