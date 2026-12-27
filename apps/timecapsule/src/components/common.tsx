import { Chips, colors, fonts, Notice, T } from '@timecapsule/ui';
import { StyleSheet, Text, View } from 'react-native';
import { DEMO_MODE, useApp } from '../lib/app';

export function LanguagePicker() {
  const { locale, setLocale } = useApp();
  return (
    <Chips
      value={locale}
      onChange={setLocale}
      options={[
        { value: 'en', label: 'English' },
        { value: 'de', label: 'Deutsch' },
      ]}
    />
  );
}

export function DemoNotice() {
  const { t } = useApp();
  return DEMO_MODE ? <Notice tone="gold">{t('demoBanner')}</Notice> : null;
}

export function AiBadge() {
  const { t } = useApp();
  return (
    <View style={styles.badge}>
      <Text style={styles.badgeText}>✦ {t('aiLabel')}</Text>
    </View>
  );
}

export function Loading() {
  const { t } = useApp();
  return <T center>{t('loading')}</T>;
}

const styles = StyleSheet.create({
  badge: { alignSelf: 'flex-start', backgroundColor: colors.wordmark, borderColor: colors.gold, borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { color: colors.white, fontFamily: fonts.bold, fontSize: 12 },
});
