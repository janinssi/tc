import type { ConsentEvent, Playback, UploadKind } from '@timecapsule/core';
import { ApiError, type ApiErrorCode, type LocalFile, type TimeCapsuleApi } from './api';

/**
 * Client for the Laravel API. Response shapes are this client's proposal: the design
 * document defines paths and behaviour but not every payload. See docs/API.md.
 */
export function createHttpApi(
  baseUrl: string,
  options: {
    onUnauthenticated?: () => void;
    fetchImpl?: typeof fetch;
    /** Native apps send the file with the file system module; the web reads it with fetch. */
    putFile?: (url: string, uri: string, headers: Record<string, string>) => Promise<{ status: number }>;
  } = {},
): TimeCapsuleApi {
  const doFetch = options.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const root = `${baseUrl.replace(/\/$/, '')}/api/v1`;
  let token: string | null = null;

  async function call<T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
    let res: Response;
    try {
      res = await doFetch(`${root}${path}`, {
        method,
        headers: {
          Accept: 'application/json',
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiError('network', 0);
    }
    if (!res.ok) {
      const payload = (await res.json().catch(() => null)) as { code?: ApiErrorCode } | null;
      if (res.status === 401 && token) options.onUnauthenticated?.();
      const fallback: ApiErrorCode =
        res.status === 401 ? 'unauthenticated' : res.status === 404 ? 'not_found' : res.status === 422 ? 'invalid_input' : 'server';
      throw new ApiError(payload?.code ?? fallback, res.status);
    }
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  }

  const id = encodeURIComponent;

  return {
    setToken: (next) => {
      token = next;
    },
    register: (email, password, locale) => call('POST', '/register', { email, password, locale }),
    signIn: (email, password) => call('POST', '/sessions', { email, password, device_name: 'mobile' }),
    signOut: () => call('DELETE', '/sessions/current'),
    forgotPassword: (email) => call('POST', '/forgot-password', { email }),
    resetPassword: (email, resetToken, password) =>
      call('POST', '/reset-password', { email, token: resetToken, password, password_confirmation: password }),
    getProfile: () => call('GET', '/profile'),
    updateProfile: (patch) => call('PATCH', '/profile', patch),
    deleteAccount: () => call('DELETE', '/account'),
    accountDeletionStatus: (receipt) => call('GET', `/account-deletion/${id(receipt)}`),

    async upload(kind: UploadKind, file: LocalFile) {
      const ticket = await call<{ upload_id: string; url: string; headers?: Record<string, string> }>(
        'POST',
        '/media-uploads/presign',
        { kind, mime_type: file.mimeType, size_bytes: file.size },
      );
      const headers = { 'Content-Type': file.mimeType, ...ticket.headers };
      let status: number;
      try {
        // No Authorization header: the presigned URL is the credential.
        status = options.putFile
          ? (await options.putFile(ticket.url, file.uri, headers)).status
          : (await doFetch(ticket.url, { method: 'PUT', headers, body: await (await doFetch(file.uri)).blob() })).status;
      } catch {
        throw new ApiError('network', 0);
      }
      if (status < 200 || status >= 300) throw new ApiError('server', status);
      return { upload_id: ticket.upload_id };
    },
    transcribe: (uploadId) => call('POST', `/media-uploads/${id(uploadId)}/transcription`),

    createProject: (input, key) => call('POST', '/memory-projects', input, { 'Idempotency-Key': key }),
    listProjects: () => call('GET', '/memory-projects'),
    getProject: (projectId) => call('GET', `/memory-projects/${id(projectId)}`),
    updateProject: (projectId, patch) => call('PATCH', `/memory-projects/${id(projectId)}`, patch),
    deleteProject: (projectId) => call('DELETE', `/memory-projects/${id(projectId)}`),
    createAttempt: (projectId, input, key) =>
      call('POST', `/memory-projects/${id(projectId)}/video-generations`, input, { 'Idempotency-Key': key }),
    listAttempts: (projectId) => call('GET', `/memory-projects/${id(projectId)}/video-generations`),
    selectVideo: (projectId, generationId) =>
      call('PUT', `/memory-projects/${id(projectId)}/selection`, { video_generation_id: generationId }),

    listMemories: () => call('GET', '/memories'),
    getPlayback: (generationId) => call<Playback>('GET', `/video-generations/${id(generationId)}/video`),
    reportVideo: (generationId, reason) => call('POST', `/video-generations/${id(generationId)}/reports`, { reason }),

    getUsage: () => call('GET', '/usage'),
    listConsents: () => call<ConsentEvent[]>('GET', '/consent-events'),
    recordConsent: (purpose, decision, mediaUploadId) =>
      call('POST', '/consent-events', { purpose, decision, policy_version: '1.0', media_upload_id: mediaUploadId }),
  };
}
