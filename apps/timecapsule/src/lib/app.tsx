import AsyncStorage from '@react-native-async-storage/async-storage';
import { createHttpApi, createMockApi, ApiError, type TimeCapsuleApi } from '@timecapsule/api-client';
import type { Locale, Profile, Session } from '@timecapsule/core';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { Image } from 'expo-image';
import { getLocales } from 'expo-localization';
import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { de } from '../i18n/de';
import { en, type Key } from '../i18n';

const apiUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
export const DEMO_MODE = !apiUrl;

const TOKEN = 'timecapsule.token';
const LOCALE = 'timecapsule.locale';

// SecureStore has no web implementation. The web build should move to Sanctum cookie sessions.
const tokenStore = {
  get: () => (Platform.OS === 'web' ? AsyncStorage.getItem(TOKEN) : SecureStore.getItemAsync(TOKEN)),
  set: (v: string) => (Platform.OS === 'web' ? AsyncStorage.setItem(TOKEN, v) : SecureStore.setItemAsync(TOKEN, v)),
  clear: () => (Platform.OS === 'web' ? AsyncStorage.removeItem(TOKEN) : SecureStore.deleteItemAsync(TOKEN)),
};

// Picked photos and recordings sit in the app cache until removed. The demo backend keeps
// only their paths, so it must leave them for that account to use again.
function clearLocalFiles() {
  if (DEMO_MODE || Platform.OS === 'web') return;
  for (const entry of new Directory(Paths.cache).list()) {
    try {
      entry.delete();
    } catch {
      // A file in use is left for the system to reclaim.
    }
  }
}

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1 } } });

interface AppState {
  api: TimeCapsuleApi;
  ready: boolean;
  user: Profile | null;
  locale: Locale;
  t: (key: Key, vars?: Record<string, string | number>) => string;
  errorText: (error: unknown) => string;
  setLocale: (locale: Locale) => void;
  startSession: (session: Session) => Promise<void>;
  endSession: () => Promise<void>;
}

const Context = createContext<AppState | null>(null);

export function useApp(): AppState {
  const value = useContext(Context);
  if (!value) throw new Error('useApp outside AppProvider');
  return value;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<Profile | null>(null);
  const [locale, setLocaleState] = useState<Locale>(getLocales()[0]?.languageCode === 'de' ? 'de' : 'en');

  /** Forget everything about the signed-in person, so the next one on this device sees none of it. */
  const forget = useCallback(async () => {
    setUser(null);
    queryClient.clear();
    clearLocalFiles();
    await Promise.allSettled([tokenStore.clear(), Image.clearMemoryCache(), Image.clearDiskCache()]);
  }, []);

  const api = useMemo<TimeCapsuleApi>(
    () =>
      apiUrl
        ? createHttpApi(apiUrl, {
            onUnauthenticated: () => void forget(),
            putFile:
              Platform.OS === 'web'
                ? undefined
                : (url, uri, headers) => new File(uri).upload(url, { httpMethod: 'PUT', headers }),
          })
        : createMockApi({
            storage: AsyncStorage,
            hash: (v) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, v),
            uuid: () => Crypto.randomUUID(),
          }),
    [forget],
  );

  useEffect(() => {
    void (async () => {
      try {
        const saved = await AsyncStorage.getItem(LOCALE);
        if (saved === 'de' || saved === 'en') setLocaleState(saved);
        const token = await tokenStore.get();
        if (token) {
          api.setToken(token);
          const profile = await api.getProfile();
          setUser(profile);
          setLocaleState(profile.locale);
        }
      } catch (error) {
        // Keep the token when offline; only drop it when the server rejects it.
        if (error instanceof ApiError && error.status === 401) await tokenStore.clear();
      } finally {
        setReady(true);
      }
    })();
  }, [api]);

  const value = useMemo<AppState>(() => {
    const dictionary = locale === 'de' ? de : en;
    const t: AppState['t'] = (key, vars) =>
      dictionary[key].replace(/\{(\w+)\}/g, (_, name: string) => String(vars?.[name] ?? ''));
    return {
      api,
      ready,
      user,
      locale,
      t,
      errorText: (error) => t(`err_${error instanceof ApiError ? error.code : 'server'}` as Key),
      setLocale: (next) => {
        setLocaleState(next);
        void AsyncStorage.setItem(LOCALE, next);
        if (user) void api.updateProfile({ locale: next }).then(setUser).catch(() => undefined);
      },
      startSession: async (session) => {
        queryClient.clear();
        api.setToken(session.token);
        await tokenStore.set(session.token);
        setLocaleState(session.user.locale);
        setUser(session.user);
      },
      endSession: async () => {
        try {
          await api.signOut();
        } catch {
          // Sign out locally even if the server cannot be reached.
        }
        api.setToken(null);
        await forget();
      },
    };
  }, [api, ready, user, locale, forget]);

  return (
    <QueryClientProvider client={queryClient}>
      <Context.Provider value={value}>{children}</Context.Provider>
    </QueryClientProvider>
  );
}
