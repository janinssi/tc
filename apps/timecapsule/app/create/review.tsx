import type { LocalFile } from '@timecapsule/api-client';
import { hasConsent, SILENT_DURATIONS, type NewProjectInput, type UploadKind } from '@timecapsule/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, Check, Chips, Notice, Screen, T } from '@timecapsule/ui';
import { Image } from 'expo-image';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { useApp } from '../../src/lib/app';
import { useDraft } from '../../src/lib/draft';

export default function Review() {
  const { api, t, errorText } = useApp();
  const { draft, update, uploads, keyFor, reset } = useDraft();
  const queryClient = useQueryClient();
  const [aiTicked, setAiTicked] = useState(false);
  const [done, setDone] = useState(false);
  const usage = useQuery({ queryKey: ['usage'], queryFn: () => api.getUsage(), refetchOnMount: 'always' });
  const consents = useQuery({ queryKey: ['consents'], queryFn: () => api.listConsents(), refetchOnMount: 'always' });
  const aiGranted = hasConsent(consents.data ?? [], 'ai_processing');

  async function uploadOnce(kind: UploadKind, file: LocalFile) {
    const existing = uploads.get(file.uri);
    if (existing) return existing;
    const { upload_id } = await api.upload(kind, file);
    uploads.set(file.uri, upload_id);
    return upload_id;
  }

  const generate = useMutation({
    mutationFn: async () => {
      if (!aiGranted) await api.recordConsent('ai_processing', 'grant');
      const photo = await uploadOnce('photo', draft.photo!);
      const voice = draft.voice ? await uploadOnce('voice_reference', draft.voice) : undefined;
      const spoken = draft.spoken ? await uploadOnce('spoken_prompt', draft.spoken) : undefined;
      if (voice) {
        const events = await api.listConsents();
        if (!hasConsent(events, 'voice_synthesis', voice)) await api.recordConsent('voice_synthesis', 'grant', voice);
      }
      const input: NewProjectInput = {
        title: draft.title.trim(),
        photo_upload_id: photo,
        voice_reference_id: voice,
        prompt_upload_id: spoken,
        prompt_text: draft.prompt.trim(),
        rights_confirmed: draft.photoRights && (!voice || draft.voiceRights),
        duration_seconds: voice ? undefined : draft.duration,
        speaker_hint: draft.speaker.trim() || undefined,
      };
      return api.createProject(input, keyFor(input));
    },
    onSuccess: (queued) => {
      setDone(true);
      void queryClient.invalidateQueries();
      router.dismissAll();
      router.push(`/project/${queued.memory_project_id}`);
      reset();
    },
  });

  if (done) return null;
  if (!draft.photo || !draft.prompt.trim()) return <Redirect href="/create" />;
  const available = usage.data?.available;

  return (
    <Screen
      footer={
        <Button
          label={`✦  ${t('generate')}`}
          onPress={() => generate.mutate()}
          busy={generate.isPending}
          disabled={!(aiGranted || aiTicked) || !available}
        />
      }
    >
      <T v="title">{t('reviewTitle')}</T>
      <Card>
        <Image source={{ uri: draft.photo.uri }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 18 }} contentFit="contain" />
        <T v="heading">{draft.title}</T>
        <T>“{draft.prompt}”</T>
        <T v="small">{t(draft.voice ? 'withVoice' : 'silent')}</T>
        {!draft.voice ? (
          <>
            <T v="label">{t('length')}</T>
            <Chips
              value={draft.duration}
              onChange={(duration) => update({ duration })}
              options={SILENT_DURATIONS.map((n) => ({ value: n as number, label: t('seconds', { n }) }))}
            />
          </>
        ) : null}
      </Card>
      {available !== undefined ? <Notice>{available > 0 ? t('cost', { n: available }) : t('err_no_credits')}</Notice> : null}
      {consents.data && !aiGranted ? <Check label={t('aiConsent')} checked={aiTicked} onChange={setAiTicked} /> : null}
      {generate.error ? <Notice tone="error">{errorText(generate.error)}</Notice> : null}
    </Screen>
  );
}
