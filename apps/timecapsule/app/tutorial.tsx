import { Button, Card, Screen, T } from '@timecapsule/ui';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useApp } from '../src/lib/app';

export default function Tutorial() {
  const { t } = useApp();
  return (
    <Screen>
      <T v="title">{t('tutorialTitle')}</T>
      <Image source={require('../assets/samples/balcony.jpg')} style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 18 }} />
      <Card>
        <T>{t('tutorial1')}</T>
        <T>{t('tutorial2')}</T>
        <T>{t('tutorial3')}</T>
      </Card>
      <Button label={t('back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
    </Screen>
  );
}
