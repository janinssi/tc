import type { LocalFile } from '@timecapsule/api-client';
import { checkUpload, hasConsent, MAX_PROMPT_LENGTH } from '@timecapsule/core';
import { useMutation } from '@tanstack/react-query';
import { Button, Check, Field, Notice, T } from '@timecapsule/ui';
import { useState } from 'react';
import { useApp } from '../lib/app';
import { useDraft } from '../lib/draft';
import { AudioPreview, Recorder } from './audio';

/** Type or speak. A spoken prompt is uploaded and transcribed automatically; editing is optional. */
export function PromptInput({
  value,
  onChange,
  recording,
  onRecording,
}: {
  value: string;
  onChange: (text: string) => void;
  recording: LocalFile | null;
  onRecording: (file: LocalFile | null) => void;
}) {
  const { api, t, errorText } = useApp();
  const { uploads } = useDraft();
  // Speaking sends audio to an AI service, so permission comes first.
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [needsConsent, setNeedsConsent] = useState(false);

  const transcribe = useMutation({
    mutationFn: async (file: LocalFile) => {
      const problem = checkUpload('spoken_prompt', file.mimeType, file.size);
      if (problem) throw new Error(problem);
      const id = uploads.get(file.uri) ?? (await api.upload('spoken_prompt', file)).upload_id;
      uploads.set(file.uri, id);
      return api.transcribe(id);
    },
    onSuccess: ({ transcript }) => onChange(transcript.slice(0, MAX_PROMPT_LENGTH)),
  });

  async function recorded(file: LocalFile) {
    onRecording(file);
    const granted = allowed ?? hasConsent(await api.listConsents().catch(() => []), 'ai_processing');
    setAllowed(granted);
    if (granted) transcribe.mutate(file);
    else setNeedsConsent(true);
  }

  async function grant() {
    await api.recordConsent('ai_processing', 'grant');
    setAllowed(true);
    setNeedsConsent(false);
    if (recording) transcribe.mutate(recording);
  }

  return (
    <>
      <Recorder label={t('recordPrompt')} onRecorded={(file) => void recorded(file)} />
      {recording ? (
        <>
          <T v="small">✓ {t('recordingSaved')}</T>
          <AudioPreview uri={recording.uri} />
          <Button kind="link" label={t('removeAudio')} onPress={() => onRecording(null)} />
        </>
      ) : null}
      {needsConsent ? <Check label={t('aiConsent')} checked={false} onChange={() => void grant().catch(() => undefined)} /> : null}
      {transcribe.isPending ? <Notice>{t('transcribing')}</Notice> : null}
      {transcribe.error ? <Notice tone="error">{errorText(transcribe.error)}</Notice> : null}
      {transcribe.data?.simulated ? <Notice tone="gold">{t('demoTranscript')}</Notice> : null}
      <Field label={t('typePrompt')} value={value} onChangeText={onChange} multiline maxLength={MAX_PROMPT_LENGTH} />
      <T v="small" style={{ textAlign: 'right' }}>{value.length} / {MAX_PROMPT_LENGTH}</T>
    </>
  );
}
