import type { ConsentEvent, ConsentPurpose, GenerationStatus, UploadKind } from './types';

export const MAX_ATTEMPTS = 5;
export const DEFAULT_MONTHLY_CREDITS = 10;
export const POLICY_VERSION = '1.0';
export const SILENT_DURATIONS = [5, 8, 10] as const;
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PROMPT_LENGTH = 300;
export const MAX_TITLE_LENGTH = 80;

export const UPLOAD_LIMITS: Record<UploadKind, { mime: readonly string[]; maxBytes: number }> = {
  photo: { mime: ['image/jpeg', 'image/png', 'image/webp'], maxBytes: 10 * 1024 * 1024 },
  voice_reference: {
    mime: ['audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/webm'],
    maxBytes: 20 * 1024 * 1024,
  },
  spoken_prompt: {
    mime: ['audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/webm'],
    maxBytes: 10 * 1024 * 1024,
  },
};

export const ACTIVE_STATUSES: readonly GenerationStatus[] = [
  'queued',
  'preparing',
  'submitted',
  'reconciling',
  'ingesting',
];

export const isActive = (status: GenerationStatus): boolean => ACTIVE_STATUSES.includes(status);

export type UploadProblem = 'file_type' | 'file_size';

export function checkUpload(kind: UploadKind, mime: string, bytes: number): UploadProblem | null {
  const limit = UPLOAD_LIMITS[kind];
  if (!limit.mime.includes(mime.split(';')[0]!.trim().toLowerCase())) return 'file_type';
  if (bytes <= 0 || bytes > limit.maxBytes) return 'file_size';
  return null;
}

export const isEmail = (value: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

/** The latest decision for a purpose wins. `uploadId` narrows voice consent to one sample. */
export function hasConsent(events: ConsentEvent[], purpose: ConsentPurpose, uploadId?: string): boolean {
  const relevant = events.filter(
    (e) => e.purpose === purpose && (!uploadId || !e.media_upload_id || e.media_upload_id === uploadId),
  );
  const last = relevant.sort((a, b) => a.id - b.id).at(-1);
  return last?.decision === 'grant';
}
