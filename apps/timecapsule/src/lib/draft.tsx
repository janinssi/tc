import type { LocalFile } from '@timecapsule/api-client';
import * as Crypto from 'expo-crypto';
import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

export interface Draft {
  photo: LocalFile | null;
  voice: LocalFile | null;
  spoken: LocalFile | null;
  speaker: string;
  photoRights: boolean;
  voiceRights: boolean;
  title: string;
  prompt: string;
  duration: number;
}

const empty: Draft = {
  photo: null,
  voice: null,
  spoken: null,
  speaker: '',
  photoRights: false,
  voiceRights: false,
  title: '',
  prompt: '',
  duration: 5,
};

interface DraftState {
  draft: Draft;
  update: (patch: Partial<Draft>) => void;
  reset: () => void;
  /** Upload ids by file URI, so a resend carries identical inputs. */
  uploads: Map<string, string>;
  /** The same payload always gets the same key; changed inputs get a new one. */
  keyFor: (payload: unknown) => string;
}

const Context = createContext<DraftState | null>(null);

export function useDraft(): DraftState {
  const value = useContext(Context);
  if (!value) throw new Error('useDraft outside DraftProvider');
  return value;
}

export function DraftProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState<Draft>(empty);
  const uploads = useRef(new Map<string, string>()).current;
  const keys = useRef(new Map<string, string>()).current;

  const value = useMemo<DraftState>(
    () => ({
      draft,
      uploads,
      update: (patch) => setDraft((d) => ({ ...d, ...patch })),
      reset: () => {
        uploads.clear();
        keys.clear();
        setDraft(empty);
      },
      keyFor: (payload) => {
        const print = JSON.stringify(payload);
        const key = keys.get(print) ?? Crypto.randomUUID();
        keys.set(print, key);
        return key;
      },
    }),
    [draft, uploads, keys],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
