import { isEmail, MIN_PASSWORD_LENGTH } from '@timecapsule/core';
import { useMutation } from '@tanstack/react-query';
import { Button, Card, Check, Field, Notice, Screen, T } from '@timecapsule/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { LanguagePicker } from '../../src/components/common';
import { useApp } from '../../src/lib/app';

export default function Register() {
  const { api, t, errorText, locale, startSession } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [storage, setStorage] = useState(false);

  const register = useMutation({
    mutationFn: async () => {
      const session = await api.register(email, password, locale);
      api.setToken(session.token);
      await api.recordConsent('storage', 'grant');
      await startSession(session);
    },
  });
  const valid = isEmail(email) && password.length >= MIN_PASSWORD_LENGTH && storage;

  return (
    <Screen topInset>
      <T v="title">{t('createAccount')}</T>
      <LanguagePicker />
      <Card>
        <Field label={t('email')} value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" />
        <Field label={t('password')} value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" placeholder={t('passwordHint')} />
        <Check label={t('storageConsent')} checked={storage} onChange={setStorage} />
        {register.error ? <Notice tone="error">{errorText(register.error)}</Notice> : null}
        <Button label={t('createAccount')} onPress={() => register.mutate()} disabled={!valid} busy={register.isPending} />
      </Card>
      <Button kind="link" label={t('back')} onPress={() => router.back()} />
    </Screen>
  );
}
