<?php

namespace App\Services\Ai;

/**
 * The paid AI stages. To connect real services, implement this and register it in
 * AppServiceProvider. Give each service only the input named here.
 */
interface AiProvider
{
    /** True when the output is a test stand-in that the app must label. */
    public function simulated(): bool;

    public function transcribe(string $audioPath, string $locale): string;

    public function writeScript(string $instructions, string $locale): string;

    /** Writes speech in the reference voice to $outPath. Returns false if no audio was produced. */
    public function synthesizeSpeech(string $script, string $referencePath, string $outPath): bool;

    /** Writes an MP4 of the photo, $seconds long, to $outPath. */
    public function animate(string $photoPath, string $motionPrompt, ?string $speechPath, int $seconds, string $outPath): void;
}
