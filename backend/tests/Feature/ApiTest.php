<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\Worker;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

/** The "What should be demonstrated" cases of section 06, on real PostgreSQL with real FFmpeg. */
class ApiTest extends TestCase
{
    use DatabaseMigrations;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        $this->withoutMiddleware(\Illuminate\Routing\Middleware\ThrottleRequests::class);
    }

    private function account(string $email): string
    {
        $token = $this->postJson('/api/v1/register', ['email' => $email, 'password' => 'password-1', 'locale' => 'en'])
            ->assertCreated()->json('token');
        $this->as($token)->consent('storage');
        $this->consent('ai_processing');

        return $token;
    }

    private function as(string $token): static
    {
        app('auth')->forgetGuards();

        return $this->withToken($token);
    }

    private function consent(string $purpose, string $decision = 'grant', ?string $sample = null): void
    {
        $this->postJson('/api/v1/consent-events', ['purpose' => $purpose, 'decision' => $decision, 'media_upload_id' => $sample])->assertCreated();
    }

    private function upload(string $kind, string $mime, string $bytes): string
    {
        $ticket = $this->postJson('/api/v1/media-uploads/presign', ['kind' => $kind, 'mime_type' => $mime, 'size_bytes' => strlen($bytes)])->assertCreated()->json();
        $this->call('PUT', $ticket['url'], [], [], [], ['CONTENT_TYPE' => $mime], $bytes)->assertNoContent();

        return $ticket['upload_id'];
    }

    private function jpeg(): string
    {
        $image = imagecreatetruecolor(400, 300);
        imagefill($image, 0, 0, imagecolorallocate($image, 200, 150, 120));
        ob_start();
        imagejpeg($image);

        return ob_get_clean();
    }

    private function wav(): string
    {
        $data = str_repeat("\0\0", 8000);

        return 'RIFF'.pack('V', 36 + strlen($data)).'WAVEfmt '.pack('VvvVVvv', 16, 1, 1, 8000, 16000, 2, 16).'data'.pack('V', strlen($data)).$data;
    }

    private function input(array $extra = []): array
    {
        return $extra + [
            'title' => 'Christmas 1985', 'prompt_text' => 'Gentle smile', 'rights_confirmed' => true,
            'photo_upload_id' => $this->upload('photo', 'image/jpeg', $this->jpeg()), 'duration_seconds' => 5,
        ];
    }

    private function generate(array $input, ?string $key = null)
    {
        return $this->withHeader('Idempotency-Key', $key ?? (string) Str::uuid())->postJson('/api/v1/memory-projects', $input);
    }

    private function again(string $project)
    {
        return $this->withHeader('Idempotency-Key', (string) Str::uuid())
            ->postJson("/api/v1/memory-projects/{$project}/video-generations", ['prompt_text' => 'Laughing together']);
    }

    private function work(): void
    {
        $this->assertTrue(app(Worker::class)->runOne());
    }

    private function assertUsage(int $used, int $reserved): void
    {
        $this->getJson('/api/v1/usage')->assertJson(['used' => $used, 'reserved' => $reserved, 'available' => 10 - $used - $reserved]);
    }

    public function test_generate_preview_save_and_play(): void
    {
        $this->account('anna@example.com');
        $queued = $this->generate($this->input())->assertStatus(202)->json();
        $this->assertUsage(0, 1);
        $this->work();
        $this->assertUsage(1, 0);
        $id = $queued['video_generation_id'];
        $this->getJson("/api/v1/memory-projects/{$queued['memory_project_id']}/video-generations")->assertJsonPath('0.status', 'ready');
        $this->getJson('/api/v1/memories')->assertExactJson([]); // A preview is not saved.
        $this->putJson("/api/v1/memory-projects/{$queued['memory_project_id']}/selection", ['video_generation_id' => $id])->assertNoContent();
        $this->getJson('/api/v1/memories')->assertJsonCount(1)->assertJsonPath('0.title', 'Christmas 1985');
        $playback = $this->getJson("/api/v1/video-generations/{$id}/video")->assertOk()->assertJson(['ai_generated' => true, 'simulated' => true, 'duration_seconds' => 5])->json();
        $this->get($playback['url'])->assertOk()->assertHeader('Content-Type', 'video/mp4');
        $this->get($playback['url'], ['Range' => 'bytes=0-99'])->assertStatus(206);
        $this->get(str_replace('signature=', 'signature=0', $playback['url']))->assertStatus(403);
    }

    public function test_resending_a_request_charges_once(): void
    {
        $this->account('anna@example.com');
        $input = $this->input();
        $key = (string) Str::uuid();
        $first = $this->generate($input, $key)->assertStatus(202)->json();
        $this->generate($input, $key)->assertStatus(202)->assertExactJson($first);
        $this->generate(['prompt_text' => 'Other'] + $input, $key)->assertStatus(409)->assertJson(['code' => 'idempotency_mismatch']);
        $this->assertSame(1, DB::table('memory_projects')->count());
        $this->assertSame(1, DB::table('usage_entries')->count());
    }

    public function test_another_account_gets_nothing(): void
    {
        $anna = $this->account('anna@example.com');
        $input = $this->input();
        $queued = $this->generate($input)->json();
        $this->work();
        $this->account('john@example.com');
        $this->getJson("/api/v1/video-generations/{$queued['video_generation_id']}/video")->assertNotFound()->assertExactJson(['code' => 'not_found']);
        $this->getJson("/api/v1/memory-projects/{$queued['memory_project_id']}")->assertNotFound();
        $this->generate($input)->assertNotFound(); // Anna's upload id is useless to John.
        $this->getJson('/api/v1/memory-projects')->assertExactJson([]);
        $this->as($anna)->getJson('/api/v1/memory-projects')->assertJsonCount(1);
    }

    public function test_five_attempts_one_selection_and_delete_keeps_the_charge(): void
    {
        $this->account('anna@example.com');
        $queued = $this->generate($this->input())->json();
        $project = $queued['memory_project_id'];
        $this->again($project)->assertStatus(409)->assertJson(['code' => 'attempt_active']);
        $this->work();
        $ids = [$queued['video_generation_id']];
        for ($n = 2; $n <= 5; $n++) {
            $ids[] = $this->again($project)->assertStatus(202)->json('video_generation_id');
            $n === 3 ? Worker::fail($ids[2], 'provider_error') : $this->work();
        }
        $this->again($project)->assertStatus(409)->assertJson(['code' => 'attempt_limit']);
        $this->assertUsage(4, 0);

        $select = fn (string $id) => $this->putJson("/api/v1/memory-projects/{$project}/selection", ['video_generation_id' => $id]);
        $select($ids[2])->assertStatus(409);
        $select($ids[0])->assertNoContent();
        $select($ids[1])->assertNoContent();
        $this->assertSame(1, DB::table('video_generations')->whereNotNull('selected_at')->count());

        $this->deleteJson("/api/v1/memory-projects/{$project}")->assertNoContent();
        $this->getJson('/api/v1/memories')->assertExactJson([]);
        $this->assertSame([], Storage::disk('local')->allFiles());
        $this->assertUsage(4, 0);
    }

    public function test_voice_permission_is_per_sample_and_can_be_withdrawn(): void
    {
        $this->account('anna@example.com');
        $voice = $this->upload('voice_reference', 'audio/wav', $this->wav());
        $input = $this->input(['voice_reference_id' => $voice]);
        $this->generate($input)->assertStatus(403)->assertJson(['code' => 'consent_voice']);
        $this->consent('voice_synthesis', 'grant', $this->upload('voice_reference', 'audio/wav', $this->wav()));
        $this->generate($input)->assertStatus(403); // A grant for another sample does not count.
        $this->consent('voice_synthesis', 'grant', $voice);
        $project = $this->generate($input)->assertStatus(202)->json('memory_project_id');
        $this->consent('voice_synthesis', 'withdraw');
        $this->work(); // Withdrawn while queued: stopped by the worker, credit returned.
        $this->getJson("/api/v1/memory-projects/{$project}")->assertJsonPath('latest.status', 'failed')->assertJsonPath('latest.failure_code', 'consent_voice');
        $this->assertUsage(0, 0);
        $this->again($project)->assertStatus(403);
    }

    public function test_uploads_are_checked(): void
    {
        $this->account('anna@example.com');
        $this->postJson('/api/v1/media-uploads/presign', ['kind' => 'photo', 'mime_type' => 'image/gif', 'size_bytes' => 5])->assertStatus(422)->assertJson(['code' => 'file_type']);
        $disguised = $this->upload('photo', 'image/jpeg', 'not really a picture');
        $this->generate($this->input(['photo_upload_id' => $disguised]))->assertStatus(422)->assertJson(['code' => 'file_type']);
        $this->consent('storage', 'withdraw');
        $this->postJson('/api/v1/media-uploads/presign', ['kind' => 'photo', 'mime_type' => 'image/png', 'size_bytes' => 5])->assertStatus(403);
    }

    public function test_the_database_itself_refuses_a_second_selection(): void
    {
        $this->account('anna@example.com');
        $project = $this->generate($this->input())->json('memory_project_id');
        $this->work();
        $this->again($project);
        $this->work();
        $this->expectException(QueryException::class);
        DB::table('video_generations')->update(['selected_at' => now()]);
    }

    public function test_account_deletion_removes_everything(): void
    {
        $token = $this->account('anna@example.com');
        $this->generate($this->input());
        $this->work();
        $receipt = $this->deleteJson('/api/v1/account')->assertStatus(202)->json('receipt');
        $this->getJson("/api/v1/account-deletion/{$receipt}")->assertJson(['status' => 'completed']);
        $this->as($token)->getJson('/api/v1/profile')->assertUnauthorized();
        $this->assertSame(0, User::count());
        $this->assertSame([], Storage::disk('local')->allFiles());
    }
}
