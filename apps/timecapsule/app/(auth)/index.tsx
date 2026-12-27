import { Button, Screen, T } from '@timecapsule/ui';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { View } from 'react-native';
import { DemoNotice, LanguagePicker } from '../../src/components/common';
import { Logo } from '../../src/components/Logo';
import { useApp } from '../../src/lib/app';

export default function Welcome() {
  const { t } = useApp();
  return (
    <Screen topInset>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <Logo size={72} />
        <T v="title">TimeCapsule</T>
        <T v="small" center>{t('tagline')}</T>
      </View>
      <Image
        source={require('../../assets/brand/grandma.jpg')}
        style={{ width: 210, height: 210, borderRadius: 105, alignSelf: 'center' }}
        contentFit="cover"
        accessibilityIgnoresInvertColors
      />
      <T v="heading" center>{t('welcomeTitle')}</T>
      <T center>{t('welcomeBody')}</T>
      <Button label={t('createAccount')} onPress={() => router.push('/register')} />
      <Button kind="secondary" label={t('signIn')} onPress={() => router.push('/login')} />
      <Button kind="link" label={t('tutorial')} onPress={() => router.push('/tutorial')} />
      <View style={{ alignItems: 'center', gap: 8 }}>
        <T v="label">{t('language')}</T>
        <LanguagePicker />
      </View>
      <DemoNotice />
    </Screen>
  );
}
