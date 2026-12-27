<?php

namespace App\Services\Ai;

use Illuminate\Support\Facades\Process;

/** No AI and no cost: fixed text, no speech, and a watermarked zoom over the photo made with FFmpeg. */
class FakeAiProvider implements AiProvider
{
    public function simulated(): bool
    {
        return true;
    }

    public function transcribe(string $audioPath, string $locale): string
    {
        return $locale === 'de'
            ? 'Lass Oma lächeln und mir zum Geburtstag gratulieren.'
            : 'Make Grandma smile and wish me a happy birthday.';
    }

    public function minReferenceSeconds(): int
    {
        return 0;
    }

    public function plan(string $instructions, string $locale): array
    {
        $script = $locale === 'de'
            ? 'Alles Gute zum Geburtstag, mein Schatz. Ich wünsche dir einen Tag voller Lachen.'
            : 'Happy birthday, my darling. I hope your day is filled with laughter.';

        return ['script' => $script, 'motion' => $instructions];
    }

    public function cloneVoice(string $referencePath): ?string
    {
        return null; // Never substitute another voice.
    }

    public function synthesizeSpeech(string $script, string $voiceId, string $outPath): void {}

    public function takeRequestLog(): array
    {
        return [];
    }

    public function animate(string $photoPath, string $motionPrompt, ?string $speechPath, int $seconds, string $outPath): void
    {
        $font = config('timecapsule.font');
        $mark = is_file($font)
            ? ",drawtext=fontfile={$font}:text='TEST VIDEO - NO AI':fontsize=28:fontcolor=white:box=1:boxcolor=black@0.6:x=w-tw-20:y=h-th-20"
            : '';
        $frames = $seconds * 25;
        $filter = 'scale=1600:1200:force_original_aspect_ratio=decrease,pad=1600:1200:(ow-iw)/2:(oh-ih)/2:color=0x2c1159,'
            ."zoompan=z='min(1+on*0.0004,1.1)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={$frames}:s=960x720:fps=25{$mark}";

        Process::timeout(240)->run([
            config('timecapsule.ffmpeg'), '-y', '-loglevel', 'error', '-i', $photoPath, '-vf', $filter,
            '-frames:v', (string) $frames, '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p',
            '-movflags', '+faststart', '-an', $outPath,
        ])->throw();
    }
}
