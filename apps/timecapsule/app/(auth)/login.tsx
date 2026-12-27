import { useMutation } from '@tanstack/react-query';
import { Button, Card, Field, Notice, Screen, T } from '@timecapsule/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { useApp } from '../../src/lib/app';

export default function Login() {
  const { api, t, errorText, startSession } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const signIn = useMutation({ mutationFn: async () => startSession(await api.signIn(email, password)) });

  return (
    <Screen topInset>
      <T v="title">{t('signIn')}</T>
      <Card>
        <Field label={t('email')} value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" />
        <Field label={t('password')} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" />
        {signIn.error ? <Notice tone="error">{errorText(signIn.error)}</Notice> : null}
        <Button label={t('signIn')} onPress={() => signIn.mutate()} disabled={!email || !password} busy={signIn.isPending} />
        <Button kind="link" label={t('forgot')} onPress={() => router.push('/forgot')} />
      </Card>
      <Button kind="link" label={t('back')} onPress={() => router.back()} />
    </Screen>
  );
}
