import { cached } from '../../src/lib/files';
import type { LocalFile } from '@timecapsule/api-client';
import { isActive, SILENT_DURATIONS, type MemoryProject, type VideoGeneration } from '@timecapsule/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, Chips, colors, Field, Notice, Screen, T } from '@timecapsule/ui';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Clip } from '../../src/components/Clip';
import { Loading } from '../../src/components/common';
import { PromptInput } from '../../src/components/PromptInput';
import { useApp } from '../../src/lib/app';
import { useDraft } from '../../src/lib/draft';

export default function Project() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { api, t, errorText } = useApp();
  const poll = (versions?: VideoGeneration[]) => (versions?.some((v) => isActive(v.status)) ? 1500 : false);
  const project = useQuery({ queryKey: ['project', id], queryFn: () => api.getProject(id) });
  const versions = useQuery({
    queryKey: ['versions', id],
    queryFn: () => api.listAttempts(id),
    refetchInterval: (q) => poll(q.state.data),
  });
  const [chosen, setChosen] = useState<string | null>(null);

  const error = project.error ?? versions.error;
  if (error) {
    return (
      <Screen>
        <Notice tone="error">{errorText(error)}</Notice>
        <Button label={t('back')} onPress={() => router.replace('/')} />
      </Screen>
    );
  }
  if (!project.data || !versions.data) return <Screen><Loading /></Screen>;
  const current = versions.data.find((v) => v.id === chosen) ?? versions.data.at(-1);
  if (!current) return <Screen><Loading /></Screen>;

  return (
    <Screen>
      <T v="title">{project.data.title}</T>
      {versions.data.length > 1 ? (
        <>
          <T v="label">{t('versions')}</T>
          <Chips
            value={current.id}
            onChange={setChosen}
            options={versions.data.map((v) => ({ value: v.id, label: `${t('attempt', { n: v.attempt_no })}${v.selected_at ? ' ✓' : ''}` }))}
          />
        </>
      ) : null}
      <Version key={current.id} project={project.data} version={current} />
      <TryAgain project={project.data} versions={versions.data} onStarted={() => setChosen(null)} />
    </Screen>
  );
}

function Version({ project, version }: { project: MemoryProject; version: VideoGeneration }) {
  const { api, t, errorText } = useApp();
  const queryClient = useQueryClient();
  const [view, setView] = useState<'clip' | 'original'>('clip');
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState('');
  const ready = version.status === 'ready';

  const playback = useQuery({ queryKey: ['playback', version.id], queryFn: () => api.getPlayback(version.id), enabled: ready, staleTime: 10 * 60_000 });
  const save = useMutation({
    mutationFn: () => api.selectVideo(project.id, version.id),
    onSuccess: () => queryClient.invalidateQueries(),
  });
  const report = useMutation({ mutationFn: () => api.reportVideo(version.id, reason.trim()) });

  if (!ready) {
    return (
      <Card>
        <Image source={cached(project.photo_url)} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 18, opacity: 0.6 }} contentFit="contain" />
        <View accessibilityLiveRegion="polite" style={{ gap: 10, alignItems: 'center' }}>
          {isActive(version.status) ? <ActivityIndicator size="large" color={colors.primary} /> : null}
          <T v="heading" center>{t(`status_${version.status}`)}</T>
          {isActive(version.status) ? <T v="small" center>{t('leaveHint')}</T> : null}
        </View>
      </Card>
    );
  }

  return (
    <Card>
      <T v="heading">{t('status_ready')}</T>
      <Chips
        value={view}
        onChange={setView}
        options={[
          { value: 'clip', label: t('showClip') },
          { value: 'original', label: t('showOriginal') },
        ]}
      />
      {view === 'original' ? (
        <Image source={cached(project.photo_url)} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 18 }} contentFit="contain" />
      ) : playback.data ? (
        <Clip playback={playback.data} />
      ) : playback.error ? (
        <Notice tone="error">{errorText(playback.error)}</Notice>
      ) : (
        <Loading />
      )}
      {version.selected_at ? (
        <Button kind="secondary" label={`✓  ${t('saved')}`} onPress={() => router.push(`/memory/${project.id}`)} />
      ) : (
        <Button label={t('save')} onPress={() => save.mutate()} busy={save.isPending} />
      )}
      {save.error ? <Notice tone="error">{errorText(save.error)}</Notice> : null}

      {report.isSuccess ? (
        <Notice>{t('reported')}</Notice>
      ) : reporting ? (
        <>
          <Field label={t('reportReason')} value={reason} onChangeText={setReason} multiline maxLength={500} />
          <Button kind="secondary" label={t('reportSend')} disabled={!reason.trim()} busy={report.isPending} onPress={() => report.mutate()} />
          {report.error ? <Notice tone="error">{errorText(report.error)}</Notice> : null}
        </>
      ) : (
        <Button kind="link" label={t('report')} onPress={() => setReporting(true)} />
      )}
    </Card>
  );
}

function TryAgain({ project, versions, onStarted }: { project: MemoryProject; versions: VideoGeneration[]; onStarted: () => void }) {
  const { api, t, errorText } = useApp();
  const { keyFor } = useDraft();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState(project.prompt_text);
  const [recording, setRecording] = useState<LocalFile | null>(null);
  const [duration, setDuration] = useState(versions.at(-1)?.duration_seconds ?? 5);
  // A deliberate new attempt has its own number; a resend of it keeps the same key.
  const submitted = useRef(versions.length);

  const again = useMutation({
    mutationFn: () => {
      const input = { prompt_text: prompt.trim(), duration_seconds: project.voice_reference_id ? undefined : duration };
      return api.createAttempt(project.id, input, keyFor({ project: project.id, after: submitted.current, ...input }));
    },
    onSuccess: async () => {
      submitted.current += 1;
      setOpen(false);
      onStarted();
      await queryClient.invalidateQueries();
    },
  });

  if (versions.some((v) => isActive(v.status))) return null;
  if (versions.length >= 5) return <Notice>{t('noAttempts')}</Notice>;
  if (!open) {
    return <Button kind="secondary" label={`↻  ${t('tryAgain')} · ${t('attemptsLeft', { n: 5 - versions.length })}`} onPress={() => setOpen(true)} />;
  }

  return (
    <Card>
      <T v="heading">{t('tryAgain')}</T>
      <T v="small">{t('tryAgainBody')}</T>
      <PromptInput value={prompt} onChange={setPrompt} recording={recording} onRecording={setRecording} />
      {!project.voice_reference_id ? (
        <Chips value={duration} onChange={setDuration} options={SILENT_DURATIONS.map((n) => ({ value: n as number, label: t('seconds', { n }) }))} />
      ) : null}
      {again.error ? <Notice tone="error">{errorText(again.error)}</Notice> : null}
      <Button label={t('generateAgain')} onPress={() => again.mutate()} disabled={!prompt.trim()} busy={again.isPending} />
      <Button kind="link" label={t('cancel')} onPress={() => setOpen(false)} />
    </Card>
  );
}
