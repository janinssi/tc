import { cached } from '../../src/lib/files';
import { isActive } from '@timecapsule/core';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, colors, Notice, Screen, T } from '@timecapsule/ui';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, View } from 'react-native';
import { DemoNotice, Loading } from '../../src/components/common';
import { Logo } from '../../src/components/Logo';
import { useApp } from '../../src/lib/app';
import { useDraft } from '../../src/lib/draft';

export default function Home() {
  const { api, t, errorText } = useApp();
  const { reset } = useDraft();
  const projects = useQuery({
    queryKey: ['projects'],
    queryFn: () => api.listProjects(),
    refetchInterval: (q) => (q.state.data?.some((p) => p.latest && isActive(p.latest.status)) ? 2000 : false),
  });
  const { refetch } = projects;
  useFocusEffect(useCallback(() => void refetch(), [refetch]));

  return (
    <Screen topInset>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Logo size={36} />
        <T v="heading">TimeCapsule</T>
      </View>
      <Card style={{ overflow: 'hidden' }}>
        <Image
          source={require('../../assets/brand/lavender.jpg')}
          style={{ position: 'absolute', right: -40, bottom: -40, width: 190, height: 190, opacity: 0.35 }}
        />
        <T v="title">{t('hello')}</T>
        <T>{t('welcomeBody')}</T>
        <Button
          label={`＋  ${t('newMemory')}`}
          onPress={() => {
            reset();
            router.push('/create');
          }}
        />
      </Card>

      <T v="heading">{t('inProgress')}</T>
      {projects.isPending ? <Loading /> : null}
      {projects.error ? (
        <>
          <Notice tone="error">{errorText(projects.error)}</Notice>
          <Button kind="secondary" label={t('retry')} onPress={() => void refetch()} />
        </>
      ) : null}
      {projects.data?.length === 0 ? <T>{t('noProjects')}</T> : null}
      {projects.data?.map((p) => (
        <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={p.title} onPress={() => router.push(`/project/${p.id}`)}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', padding: 12 }}>
            <Image source={cached(p.photo_url)} style={{ width: 76, height: 76, borderRadius: 14, backgroundColor: colors.pill }} />
            <View style={{ flex: 1, gap: 2 }}>
              <T v="label" numberOfLines={1}>{p.title}</T>
              {p.latest ? <T v="small">{t(`status_${p.latest.status}`)}</T> : null}
              <T v="small" style={{ color: colors.primary }}>
                {p.selected ? `✓ ${t('savedBadge')} · ` : ''}
                {t('attemptsLeft', { n: p.attempts_remaining })}
              </T>
            </View>
          </Card>
        </Pressable>
      ))}
      <DemoNotice />
    </Screen>
  );
}
