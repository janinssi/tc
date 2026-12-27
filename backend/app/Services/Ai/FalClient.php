<?php

namespace App\Services\Ai;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Sleep;

/** fal's queue API: submit, poll, fetch the result. */
class FalClient
{
    public function __construct(private string $key, private int $timeoutSeconds = 480) {}

    /** @return array{0: string, 1: array} The request id and the model's output. */
    public function run(string $model, array $input): array
    {
        $job = $this->send($model, fn (PendingRequest $http) => $http->withHeaders([
            // Ask fal not to keep the request, and to delete files it makes after an hour.
            'X-Fal-Store-IO' => '0',
            'X-Fal-Object-Lifecycle-Preference' => json_encode(['expiration_duration_seconds' => 3600]),
        ])->post("https://queue.fal.run/{$model}", $input));

        $id = (string) $job->json('request_id');
        $statusUrl = $this->queueUrl($model, $job->json('status_url'));
        $resultUrl = $this->queueUrl($model, $job->json('response_url'));

        $deadline = now()->addSeconds($this->timeoutSeconds);
        while (true) {
            $status = $this->send($model, fn (PendingRequest $http) => $http->get($statusUrl));
            if ($status->json('status') === 'COMPLETED') {
                break;
            }
            if (now()->greaterThan($deadline)) {
                throw new ProviderError("fal {$model} ({$id}): timed out");
            }
            Sleep::for(2)->seconds();
        }
        if ($status->json('error')) {
            throw new ProviderError("fal {$model} ({$id}): ".mb_substr((string) json_encode($status->json('error')), 0, 500));
        }

        return [$id, $this->send($model, fn (PendingRequest $http) => $http->get($resultUrl))->json()];
    }

    /** Saves an output file. No API key is sent: output links are on fal's file host. */
    public function download(?string $url, string $to): void
    {
        if (! $url || ! str_starts_with($url, 'https://')) {
            throw new ProviderError('fal: no output file');
        }
        try {
            $response = Http::timeout(180)->sink($to)->get($url);
        } catch (ConnectionException $e) {
            throw new ProviderError("fal download: {$e->getMessage()}");
        }
        if ($response->failed()) {
            throw new ProviderError("fal download: HTTP {$response->status()}");
        }
        // Http::fake does not write to the sink.
        if (! is_file($to) || filesize($to) === 0) {
            file_put_contents($to, $response->body());
        }
    }

    private function queueUrl(string $model, mixed $url): string
    {
        // The key is only ever sent to fal's queue.
        if (! is_string($url) || ! str_starts_with($url, 'https://queue.fal.run/')) {
            throw new ProviderError("fal {$model}: unexpected queue response");
        }

        return $url;
    }

    private function send(string $model, callable $call): Response
    {
        try {
            $response = $call(Http::withHeaders(['Authorization' => "Key {$this->key}"])->timeout(60));
        } catch (ConnectionException $e) {
            throw new ProviderError("fal {$model}: {$e->getMessage()}");
        }
        if ($response->failed()) {
            throw new ProviderError("fal {$model}: HTTP {$response->status()} ".mb_substr($response->body(), 0, 500));
        }

        return $response;
    }
}
