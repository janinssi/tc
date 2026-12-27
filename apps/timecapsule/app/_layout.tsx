import {
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { colors, fonts } from '@timecapsule/ui';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from '../src/lib/app';
import { DraftProvider } from '../src/lib/draft';

// A deep link into a project still gets a back button to the tabs.
export const unstable_settings = { anchor: '(tabs)' };

function Navigator() {
  const { ready, user, t } = useApp();
  const [loaded, fontError] = useFonts({ PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold });
  if (!ready || (!loaded && !fontError)) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: '#fdf2f6' }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }
  const header = {
    headerStyle: { backgroundColor: '#fdf2f6' },
    headerTintColor: colors.primary,
    headerTitleStyle: { fontFamily: fonts.bold, color: colors.title },
    headerShadowVisible: false,
    headerBackButtonDisplayMode: 'minimal' as const,
  };
  return (
    // Keyed by account so no screen state survives a change of user.
    <DraftProvider key={user?.id ?? 'guest'}>
      <Stack screenOptions={header}>
        <Stack.Protected guard={!user}>
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={!!user}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false, title: t('tabHome') }} />
          <Stack.Screen name="create/index" options={{ title: t('step', { n: 1 }) }} />
          <Stack.Screen name="create/instructions" options={{ title: t('step', { n: 2 }) }} />
          <Stack.Screen name="create/review" options={{ title: t('step', { n: 3 }) }} />
          <Stack.Screen name="project/[id]" options={{ title: '' }} />
          <Stack.Screen name="memory/[id]" options={{ title: '' }} />
        </Stack.Protected>
        <Stack.Screen name="tutorial" options={{ title: t('tutorial'), presentation: 'modal' }} />
      </Stack>
    </DraftProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <StatusBar style="dark" />
        <Navigator />
      </AppProvider>
    </SafeAreaProvider>
  );
}
