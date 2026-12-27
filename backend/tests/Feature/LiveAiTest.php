<?php

namespace Tests\Feature;

use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Sleep;
use Illuminate\Support\Str;

/** The real provider against stand-in HTTP replies: nothing leaves this computer. */
class LiveAiTest extends ApiTestCase
{
    private array $sent = [];

    protected function setUp(): void
    {
        parent::setUp();
        config(['timecapsule.ai_provider' => 'live', 'timecapsule.keys' => ['anthropic' => null, 'gemini' => 'g-key', 'fal' => 'f-key']]);
        Sleep::fake();
        Http::preventStrayRequests();
    }

    private function media(string $extension, array $arguments): string
    {
        $path = sys_get_temp_dir().'/tc-test-'.Str::uuid().'.'.$extension;
        Process::run(['ffmpeg', '-y', '-loglevel', 'error', ...$arguments, $path])->throw();
        $bytes = file_get_contents($path);
        unlink($path);

        return $bytes;
    }

    private function providers(bool $videoFails = false): void
    {
        $tone = $this->media('mp3', ['-f', 'lavfi', '-i', 'sine=duration=3']);
        // A video that carries its own sound, which must not survive.
        $clip = $this->media('mp4', ['-f', 'lavfi', '-i', 'color=c=blue:s=320x240:d=5', '-f', 'lavfi', '-i', 'sine=frequency=900:duration=5', '-pix_fmt', 'yuv420p', '-shortest']);

        Http::fake(function (Request $request) use ($tone, $clip, $videoFails) {
            $url = $request->url();
            $this->sent[] = $request;
            if (str_contains($url, 'generativelanguage')) {
                return Http::response(['candidates' => [['content' => ['parts' => [['text' => json_encode(['script' => 'Hello my dear.', 'motion' => 'A soft smile.'])]]]]]]);
            }
            if ($url === 'https://api.anthropic.com/v1/messages') {
                return Http::response(['stop_reason' => 'end_turn', 'content' => [
                    ['type' => 'thinking', 'thinking' => ''],
                    ['type' => 'text', 'text' => json_encode(['script' => 'Hello from Claude.', 'motion' => 'A slow wave.'])],
                ]]);
            }
            if ($url === 'https://files.example/speech.mp3') {
                return Http::response($tone);
            }
            if ($url === 'https://files.example/video.mp4') {
                return Http::response($clip);
            }
            if ($request->method() === 'POST') {
                $kind = str_contains($url, 'voice-clone') ? 'clone' : (str_contains($url, 'speech-02') ? 'speech' : 'video');

                return Http::response(['request_id' => "r-{$kind}", 'status_url' => "https://queue.fal.run/x/requests/{$kind}/status", 'response_url' => "https://queue.fal.run/x/requests/{$kind}"]);
            }
            $kind = Str::of($url)->after('/requests/')->before('/')->toString();
            if (str_ends_with($url, '/status')) {
                return Http::response(['status' => 'COMPLETED'] + ($videoFails && $kind === 'video' ? ['error' => 'boom'] : []));
            }

            return Http::response(match ($kind) {
                'clone' => ['custom_voice_id' => 'voice-1'],
                'speech' => ['audio' => ['url' => 'https://files.example/speech.mp3']],
                default => ['video' => ['url' => 'https://files.example/video.mp4']],
            });
        });
    }

    private function posts(string $model): array
    {
        return array_values(array_filter($this->sent, fn (Request $r) => $r->method() === 'POST' && str_contains($r->url(), $model)));
    }

    private function streams(string $key): string
    {
        return trim(Process::run(['ffprobe', '-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', Storage::disk('local')->path($key)])->output());
    }

    private function voiceInput(int $seconds = 11): array
    {
        $voice = $this->upload('voice_reference', 'audio/mpeg', $this->media('mp3', ['-f', 'lavfi', '-i', "sine=duration={$seconds}"]));
        $this->consent('voice_synthesis', 'grant', $voice);

        return $this->input(['voice_reference_id' => $voice]);
    }

    public function test_silent_video_uses_the_video_model_and_drops_its_audio(): void
    {
        $this->providers();
        $this->account('anna@example.com');
        $this->generate($this->input())->assertStatus(202);
        $this->work();

        $row = DB::table('video_generations')->first();
        $this->assertSame('ready', $row->status);
        $this->assertSame('video', $this->streams($row->video_key));
        $request = $this->posts('h3-max-turbo/image-to-video')[0];
        $this->assertFalse($request['generate_audio']);
        $this->assertStringStartsWith('data:image/jpeg;base64,', $request['image_url']);
        $this->assertStringStartsWith('A soft smile.', $request['prompt']);
        $this->assertSame(['Key f-key'], $request->header('Authorization'));
        $this->assertSame(['0'], $request->header('X-Fal-Store-IO'));
        $this->assertSame([], $this->posts('voice-clone'));
        $this->assertStringContainsString('r-video', $row->stage_details);
        foreach ($this->sent as $sent) { // The fal key never goes to file links or Google.
            if (! str_starts_with($sent->url(), 'https://queue.fal.run/')) {
                $this->assertSame([], $sent->header('Authorization'));
            }
        }
    }

    public function test_voice_is_cloned_once_and_lip_synced(): void
    {
        $this->providers();
        $this->account('anna@example.com');
        $project = $this->generate($this->voiceInput())->assertStatus(202)->json('memory_project_id');
        $this->work();
        $this->again($project)->assertStatus(202);
        $this->work();

        $this->assertCount(1, $this->posts('voice-clone'));
        $this->assertCount(2, $this->posts('speech-02-hd'));
        $this->assertSame('voice-1', $this->posts('speech-02-hd')[1]['voice_setting']['voice_id']);
        $lipsync = $this->posts('lip-sync/image-to-video');
        $this->assertCount(2, $lipsync);
        $this->assertStringStartsWith('data:audio/mpeg;base64,', $lipsync[0]['audio_url']);
        $row = DB::table('video_generations')->first();
        $this->assertSame('ready', $row->status);
        $this->assertSame('Hello my dear.', $row->script_text);
        $this->assertSame("video\naudio", $this->streams($row->video_key));
        $this->assertNotNull($row->speech_key);
    }

    public function test_a_claude_key_writes_the_script_without_gemini(): void
    {
        config(['timecapsule.keys' => ['anthropic' => 'c-key', 'gemini' => null, 'fal' => 'f-key']]);
        $this->providers();
        $this->account('anna@example.com');
        $this->generate($this->voiceInput())->assertStatus(202);
        $this->work();

        $this->assertSame('Hello from Claude.', DB::table('video_generations')->value('script_text'));
        $claude = $this->posts('api.anthropic.com')[0];
        $this->assertSame(['c-key'], $claude->header('x-api-key'));
        $this->assertSame('claude-sonnet-5-6', $claude['model']);
        $this->assertSame([], $this->posts('generativelanguage'));
    }

    public function test_a_provider_failure_returns_the_credit(): void
    {
        $this->providers(videoFails: true);
        $this->account('anna@example.com');
        $this->generate($this->input())->assertStatus(202);
        $this->work();
        $this->assertSame('provider_error', DB::table('video_generations')->value('failure_code'));
        $this->assertUsage(0, 0);
    }

    public function test_a_short_voice_sample_is_refused_before_anything_is_charged(): void
    {
        $this->providers();
        $this->account('anna@example.com');
        $this->generate($this->voiceInput(4))->assertStatus(422)->assertJson(['code' => 'voice_too_short']);
        $this->assertUsage(0, 0);
        $this->assertSame([], $this->sent);
    }
}
