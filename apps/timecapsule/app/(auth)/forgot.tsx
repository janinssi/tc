import { isEmail } from '@timecapsule/core';
import { useMutation } from '@tanstack/react-query';
import { Button, Card, Field, Notice, Screen, T } from '@timecapsule/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { useApp } from '../../src/lib/app';

export default function Forgot() {
  const { api, t, errorText } = useApp();
  const [email, setEmail] = useState('');
  const send = useMutation({ mutationFn: () => api.forgotPassword(email) });

  return (
    <Screen topInset>
      <T v="title">{t('forgotTitle')}</T>
      <Card>
        <Field label={t('email')} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
        {send.isSuccess ? <Notice>{t('forgotSent')}</Notice> : null}
        {send.error ? <Notice tone="error">{errorText(send.error)}</Notice> : null}
        <Button label={t('forgotSend')} onPress={() => send.mutate()} disabled={!isEmail(email)} busy={send.isPending} />
      </Card>
      <Button kind="link" label={t('back')} onPress={() => router.back()} />
    </Screen>
  );
}
