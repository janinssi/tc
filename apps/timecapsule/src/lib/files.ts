import type { LocalFile } from '@timecapsule/api-client';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';

const MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  m4a: 'audio/m4a',
  mp4: 'audio/mp4',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  webm: 'audio/webm',
};

/** Reads the real size and settles the MIME type before anything is uploaded. */
export async function describeFile(uri: string, mimeType?: string | null, size?: number | null): Promise<LocalFile> {
  const extension = uri.split('?')[0]!.split('.').pop()?.toLowerCase() ?? '';
  let bytes = size ?? 0;
  let mime = mimeType ?? MIME[extension] ?? '';
  if (!bytes || !mime) {
    if (Platform.OS === 'web') {
      const blob = await (await fetch(uri)).blob();
      bytes ||= blob.size;
      mime ||= blob.type;
    } else {
      bytes ||= new File(uri).size;
    }
  }
  return { uri, mimeType: mime, size: bytes };
}

/**
 * Server links are signed and change on every request. Cache by the file's path so a refresh
 * does not download (or flicker) the same picture again.
 */
export function cached(uri: string) {
  return uri.startsWith('http') ? { uri, cacheKey: uri.split('?')[0] } : { uri };
}
