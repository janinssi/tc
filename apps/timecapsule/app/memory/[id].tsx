import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, ConfirmDialog, Notice, Screen, T } from '@timecapsule/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Clip } from '../../src/components/Clip';
import { Loading } from '../../src/components/common';
import { useApp } from '../../src/lib/app';

export default function Memory() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { api, t, errorText } = useApp();
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const project = useQuery({ queryKey: ['project', id], queryFn: () => api.getProject(id) });
  const selected = project.data?.selected;
  const playback = useQuery({
    queryKey: ['playback', selected?.id],
    queryFn: () => api.getPlayback(selected!.id),
    enabled: !!selected,
    staleTime: 10 * 60_000,
  });
  const remove = useMutation({
    mutationFn: () => api.deleteProject(id),
    onSuccess: () => {
      setConfirming(false);
      router.dismissAll();
      router.replace('/memories');
      queryClient.removeQueries({ queryKey: ['project', id] });
      void queryClient.invalidateQueries();
    },
  });
  const error = project.error ?? playback.error;

  return (
    <Screen>
      {error && !remove.isSuccess ? <Notice tone="error">{errorText(error)}</Notice> : null}
      {project.data ? <T v="title">{project.data.title}</T> : null}
      {playback.data ? (
        <Card>
          <Clip key={selected?.id} playback={playback.data} />
        </Card>
      ) : !error ? (
        <Loading />
      ) : null}
      {project.data ? (
        <>
          <Button kind="secondary" label={t('versions')} onPress={() => router.push(`/project/${id}`)} />
          <Button kind="link" label={t('deleteMemory')} onPress={() => setConfirming(true)} />
        </>
      ) : null}
      {remove.error ? <Notice tone="error">{errorText(remove.error)}</Notice> : null}
      <ConfirmDialog
        visible={confirming}
        title={t('deleteTitle')}
        body={t('deleteBody')}
        confirmLabel={t('delete')}
        cancelLabel={t('cancel')}
        busy={remove.isPending}
        onConfirm={() => remove.mutate()}
        onCancel={() => setConfirming(false)}
      />
    </Screen>
  );
}
