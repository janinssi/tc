import { cached } from '../../src/lib/files';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, Notice, Screen, T } from '@timecapsule/ui';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, View } from 'react-native';
import { AiBadge, Loading } from '../../src/components/common';
import { useApp } from '../../src/lib/app';

export default function Memories() {
  const { api, t, errorText, locale } = useApp();
  const memories = useQuery({ queryKey: ['memories'], queryFn: () => api.listMemories() });
  const { refetch } = memories;
  // Refetch on focus so memories saved on another device appear.
  useFocusEffect(useCallback(() => void refetch(), [refetch]));

  return (
    <Screen topInset>
      <T v="title">{t('memoriesTitle')}</T>
      {memories.isPending ? <Loading /> : null}
      {memories.error ? (
        <>
          <Notice tone="error">{errorText(memories.error)}</Notice>
          <Button kind="secondary" label={t('retry')} onPress={() => void refetch()} />
        </>
      ) : null}
      {memories.data?.length === 0 ? <T>{t('noMemories')}</T> : null}
      {memories.data?.map((m) => (
        <Pressable
          key={m.memory_project_id}
          accessibilityRole="button"
          accessibilityLabel={`${m.title}, ${t('aiLabel')}`}
          onPress={() => router.push(`/memory/${m.memory_project_id}`)}
        >
          <Card style={{ padding: 12 }}>
            <Image source={cached(m.poster_url)} style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 16 }} />
            <AiBadge />
            <View>
              <T v="heading">{m.title}</T>
              <T v="small">{new Date(m.selected_at).toLocaleDateString(locale === 'de' ? 'de-DE' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</T>
            </View>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}
