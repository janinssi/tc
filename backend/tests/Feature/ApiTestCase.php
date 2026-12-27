<?php

namespace Tests\Feature;

use App\Services\Worker;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

abstract class ApiTestCase extends TestCase
{
    use DatabaseMigrations;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        $this->withoutMiddleware(ThrottleRequests::class);
    }

    protected function account(string $email): string
    {
        $token = $this->postJson('/api/v1/register', ['email' => $email, 'password' => 'password-1', 'locale' => 'en'])
            ->assertCreated()->json('token');
        $this->as($token)->consent('storage');
        $this->consent('ai_processing');

        return $token;
    }

    protected function as(string $token): static
    {
        app('auth')->forgetGuards();

        return $this->withToken($token);
    }

    protected function consent(string $purpose, string $decision = 'grant', ?string $sample = null): void
    {
        $this->postJson('/api/v1/consent-events', ['purpose' => $purpose, 'decision' => $decision, 'media_upload_id' => $sample])->assertCreated();
    }

    protected function upload(string $kind, string $mime, string $bytes): string
    {
        $ticket = $this->postJson('/api/v1/media-uploads/presign', ['kind' => $kind, 'mime_type' => $mime, 'size_bytes' => strlen($bytes)])->assertCreated()->json();
        $this->call('PUT', $ticket['url'], [], [], [], ['CONTENT_TYPE' => $mime], $bytes)->assertNoContent();

        return $ticket['upload_id'];
    }

    protected function jpeg(): string
    {
        $image = imagecreatetruecolor(400, 300);
        imagefill($image, 0, 0, imagecolorallocate($image, 200, 150, 120));
        ob_start();
        imagejpeg($image);

        return ob_get_clean();
    }

    protected function wav(): string
    {
        $data = str_repeat("\0\0", 8000);

        return 'RIFF'.pack('V', 36 + strlen($data)).'WAVEfmt '.pack('VvvVVvv', 16, 1, 1, 8000, 16000, 2, 16).'data'.pack('V', strlen($data)).$data;
    }

    protected function input(array $extra = []): array
    {
        return $extra + [
            'title' => 'Christmas 1985', 'prompt_text' => 'Gentle smile', 'rights_confirmed' => true,
            'photo_upload_id' => $this->upload('photo', 'image/jpeg', $this->jpeg()), 'duration_seconds' => 5,
        ];
    }

    protected function generate(array $input, ?string $key = null)
    {
        return $this->withHeader('Idempotency-Key', $key ?? (string) Str::uuid())->postJson('/api/v1/memory-projects', $input);
    }

    protected function again(string $project)
    {
        return $this->withHeader('Idempotency-Key', (string) Str::uuid())
            ->postJson("/api/v1/memory-projects/{$project}/video-generations", ['prompt_text' => 'Laughing together']);
    }

    protected function work(): void
    {
        $this->assertTrue(app(Worker::class)->runOne());
    }

    protected function assertUsage(int $used, int $reserved): void
    {
        $this->getJson('/api/v1/usage')->assertJson(['used' => $used, 'reserved' => $reserved, 'available' => 10 - $used - $reserved]);
    }
}
