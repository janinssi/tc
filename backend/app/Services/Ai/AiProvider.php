<?php

namespace App\Services\Ai;

/**
 * The paid AI stages. FakeAiProvider costs nothing; LiveAiProvider calls Google and fal.
 * Each service is given only the input named here.
 */
interface AiProvider
{
    /** True when the output is a test stand-in that the app must label. */
    public function simulated(): bool;

    /** Shortest voice sample the voice service accepts. */
    public function minReferenceSeconds(): int;

    public function transcribe(string $audioPath, string $locale): string;

    /** @return array{script: string, motion: string} The words to speak and how the photo should move. */
    public function plan(string $instructions, string $locale): array;

    /** Creates a voice from the sample and returns its id, or null when no voice can be made. */
    public function cloneVoice(string $referencePath): ?string;

    /** Writes speech in the cloned voice to $outPath (MP3). */
    public function synthesizeSpeech(string $script, string $voiceId, string $outPath): void;

    /** Writes an MP4 of the photo to $outPath. With speech, it is the video's only sound. */
    public function animate(string $photoPath, string $motionPrompt, ?string $speechPath, int $seconds, string $outPath): void;

    /** Returns and clears the provider requests made so far, for the attempt's record. */
    public function takeRequestLog(): array;
}
