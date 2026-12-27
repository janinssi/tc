import type {
  AttemptInput,
  ConsentDecision,
  ConsentEvent,
  ConsentPurpose,
  Locale,
  MemoryProject,
  NewProjectInput,
  Playback,
  Profile,
  Queued,
  SavedMemory,
  Session,
  UploadKind,
  Usage,
  VideoGeneration,
} from '@timecapsule/core';

export interface LocalFile {
  uri: string;
  mimeType: string;
  size: number;
}

export type ApiErrorCode =
  | 'unauthenticated'
  | 'invalid_credentials'
  | 'email_taken'
  | 'invalid_input'
  | 'not_found'
  | 'file_type'
  | 'file_size'
  | 'consent_storage'
  | 'consent_ai'
  | 'consent_voice'
  | 'rights_required'
  | 'no_credits'
  | 'attempt_limit'
  | 'attempt_active'
  | 'not_ready'
  | 'idempotency_mismatch'
  | 'network'
  | 'server';

export class ApiError extends Error {
  constructor(
    readonly code: ApiErrorCode,
    readonly status: number = 400,
  ) {
    super(code);
    this.name = 'ApiError';
  }
}

/** The /api/v1 surface from section 08 of the design document. */
export interface TimeCapsuleApi {
  setToken(token: string | null): void;

  register(email: string, password: string, locale: Locale): Promise<Session>;
  signIn(email: string, password: string): Promise<Session>;
  signOut(): Promise<void>;
  forgotPassword(email: string): Promise<void>;
  resetPassword(email: string, token: string, password: string): Promise<void>;
  getProfile(): Promise<Profile>;
  updateProfile(patch: { locale?: Locale }): Promise<Profile>;
  deleteAccount(): Promise<{ receipt: string }>;
  accountDeletionStatus(receipt: string): Promise<{ status: 'pending' | 'completed' }>;

  /** Presigns, then sends the file straight to private storage. */
  upload(kind: UploadKind, file: LocalFile): Promise<{ upload_id: string }>;
  transcribe(uploadId: string): Promise<{ transcript: string; simulated?: boolean }>;

  createProject(input: NewProjectInput, idempotencyKey: string): Promise<Queued>;
  listProjects(): Promise<MemoryProject[]>;
  getProject(id: string): Promise<MemoryProject>;
  updateProject(id: string, patch: { title?: string; prompt_text?: string }): Promise<MemoryProject>;
  deleteProject(id: string): Promise<void>;
  createAttempt(projectId: string, input: AttemptInput, idempotencyKey: string): Promise<Queued>;
  listAttempts(projectId: string): Promise<VideoGeneration[]>;
  selectVideo(projectId: string, generationId: string): Promise<void>;

  listMemories(): Promise<SavedMemory[]>;
  getPlayback(generationId: string): Promise<Playback>;
  reportVideo(generationId: string, reason: string): Promise<void>;

  getUsage(): Promise<Usage>;
  listConsents(): Promise<ConsentEvent[]>;
  recordConsent(purpose: ConsentPurpose, decision: ConsentDecision, mediaUploadId?: string): Promise<ConsentEvent>;
}
