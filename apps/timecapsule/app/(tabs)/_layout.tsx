import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, fonts } from '@timecapsule/ui';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../../src/lib/app';

type Name = ComponentProps<typeof Ionicons>['name'];

const icon = (filled: Name, outline: Name) =>
  function TabIcon({ focused }: { focused: boolean }) {
    return (
      <View style={{ width: 56, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? colors.pill : 'transparent' }}>
        <Ionicons name={focused ? filled : outline} size={23} color={focused ? colors.wordmark : colors.body} />
      </View>
    );
  };

export default function TabsLayout() {
  const { t } = useApp();
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: { height: 72 + bottom, paddingTop: 6, paddingBottom: bottom + 8 },
        tabBarLabelPosition: 'below-icon',
        tabBarActiveTintColor: colors.title,
        tabBarInactiveTintColor: colors.body,
        tabBarLabelStyle: { fontFamily: fonts.bold, fontSize: 12 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabHome'), tabBarIcon: icon('home', 'home-outline') }} />
      <Tabs.Screen name="memories" options={{ title: t('tabMemories'), tabBarIcon: icon('play-circle', 'play-circle-outline') }} />
      <Tabs.Screen name="profile" options={{ title: t('tabProfile'), tabBarIcon: icon('person', 'person-outline') }} />
    </Tabs>
  );
}
