// Opened by the emailed link: timecapsule://reset-password?token=…&email=…
import { MIN_PASSWORD_LENGTH } from '@timecapsule/core';
import { useMutation } from '@tanstack/react-query';
import { Button, Card, Field, Notice, Screen, T } from '@timecapsule/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useApp } from '../../src/lib/app';

export default function ResetPassword() {
  const { api, t, errorText } = useApp();
  const { token, email } = useLocalSearchParams<{ token?: string; email?: string }>();
  const [password, setPassword] = useState('');
  const reset = useMutation({ mutationFn: () => api.resetPassword(email ?? '', token ?? '', password) });

  return (
    <Screen topInset>
      <T v="title">{t('resetTitle')}</T>
      <Card>
        <Field label={t('password')} value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" placeholder={t('passwordHint')} />
        {reset.isSuccess ? <Notice>{t('resetDone')}</Notice> : null}
        {reset.error ? <Notice tone="error">{errorText(reset.error)}</Notice> : null}
        <Button label={t('resetSave')} onPress={() => reset.mutate()} disabled={!token || !email || password.length < MIN_PASSWORD_LENGTH || reset.isSuccess} busy={reset.isPending} />
      </Card>
      <Button kind="link" label={t('signIn')} onPress={() => router.replace('/login')} />
    </Screen>
  );
}
