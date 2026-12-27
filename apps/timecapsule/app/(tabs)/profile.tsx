import { hasConsent, type ConsentPurpose } from '@timecapsule/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, ConfirmDialog, Notice, Screen, T } from '@timecapsule/ui';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Platform, View } from 'react-native';
import { LanguagePicker } from '../../src/components/common';
import { useApp } from '../../src/lib/app';

const PURPOSES: ConsentPurpose[] = ['storage', 'ai_processing', 'voice_synthesis'];

export default function Profile() {
  const { api, t, errorText, user, endSession } = useApp();
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const usage = useQuery({ queryKey: ['usage'], queryFn: () => api.getUsage() });
  const consents = useQuery({ queryKey: ['consents'], queryFn: () => api.listConsents() });
  const { refetch: refetchUsage } = usage;
  const { refetch: refetchConsents } = consents;
  useFocusEffect(
    useCallback(() => {
      void refetchUsage();
      void refetchConsents();
    }, [refetchUsage, refetchConsents]),
  );

  const consent = useMutation({
    mutationFn: ({ purpose, grant }: { purpose: ConsentPurpose; grant: boolean }) =>
      api.recordConsent(purpose, grant ? 'grant' : 'withdraw'),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['consents'] }),
  });
  const remove = useMutation({
    mutationFn: () => api.deleteAccount(),
    onSuccess: async ({ receipt }) => {
      const message = t('deletionStarted', { receipt });
      if (Platform.OS === 'web') globalThis.alert(message);
      else Alert.alert(t('deleteAccount'), message);
      await endSession();
    },
  });

  return (
    <Screen topInset>
      <T v="title">{t('profileTitle')}</T>
      <Card>
        <T v="label">{user?.email}</T>
        <T v="label">{t('language')}</T>
        <LanguagePicker />
      </Card>
      <Card>
        <T v="heading">{t('usage')}</T>
        {usage.data ? <T>{t('usageLine', { ...usage.data })}</T> : <T>{t('loading')}</T>}
      </Card>
      <Card>
        <T v="heading">{t('permissions')}</T>
        {PURPOSES.map((purpose) => {
          // Voice permission is per sample; the row shows whether any voice use is currently allowed.
          const on = hasConsent(consents.data ?? [], purpose);
          return (
            <View key={purpose} style={{ gap: 6 }}>
              <T v="label">{t(`perm_${purpose}`)}</T>
              <T v="small">{t(on ? 'granted' : 'withdrawn')}</T>
              {purpose !== 'voice_synthesis' || on ? (
                <Button
                  kind="secondary"
                  label={`${t(on ? 'withdraw' : 'allow')}: ${t(`perm_${purpose}`)}`}
                  onPress={() => consent.mutate({ purpose, grant: !on })}
                  disabled={!consents.data || consent.isPending}
                />
              ) : null}
            </View>
          );
        })}
        <T v="small">{t('voicePermNote')}</T>
        {consent.error ? <Notice tone="error">{errorText(consent.error)}</Notice> : null}
      </Card>
      <Button label={t('signOut')} onPress={() => void endSession()} />
      <Button kind="link" label={t('deleteAccount')} onPress={() => setConfirming(true)} />
      {remove.error ? <Notice tone="error">{errorText(remove.error)}</Notice> : null}
      <ConfirmDialog
        visible={confirming}
        title={t('deleteAccount')}
        body={t('deleteAccountBody')}
        confirmLabel={t('delete')}
        cancelLabel={t('cancel')}
        busy={remove.isPending}
        onConfirm={() => remove.mutate()}
        onCancel={() => setConfirming(false)}
      />
    </Screen>
  );
}
