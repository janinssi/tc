export type Locale = 'en' | 'de';

export type GenerationStatus =
  | 'queued'
  | 'preparing'
  | 'submitted'
  | 'reconciling'
  | 'ingesting'
  | 'ready'
  | 'failed'
  | 'cancelled';

export type UploadKind = 'photo' | 'voice_reference' | 'spoken_prompt';
export type ConsentPurpose = 'storage' | 'ai_processing' | 'voice_synthesis';
export type ConsentDecision = 'grant' | 'withdraw';

export interface Profile {
  id: string;
  email: string;
  locale: Locale;
  monthly_limit: number;
  deletion_requested_at: string | null;
}

export interface Session {
  token: string;
  user: Profile;
}

export interface VideoGeneration {
  id: string;
  memory_project_id: string;
  attempt_no: number;
  status: GenerationStatus;
  prompt_snapshot: string;
  script_text: string | null;
  duration_seconds: number | null;
  has_voice: boolean;
  selected_at: string | null;
  failure_code: string | null;
  created_at: string;
}

export interface MemoryProject {
  id: string;
  title: string;
  prompt_text: string;
  /** Short-lived authorised link to the original photo. */
  photo_url: string;
  voice_reference_id: string | null;
  speaker_hint: string | null;
  attempts_used: number;
  attempts_remaining: number;
  latest: VideoGeneration | null;
  selected: VideoGeneration | null;
  created_at: string;
}

export interface SavedMemory {
  memory_project_id: string;
  video_generation_id: string;
  title: string;
  poster_url: string;
  selected_at: string;
}

export interface Playback {
  /** Null only for the built-in demo backend, which cannot render real video. */
  url: string | null;
  poster_url: string;
  script_text: string | null;
  duration_seconds: number;
  ai_generated: true;
  /** True when no AI was used, so the app can say so. */
  simulated?: boolean;
}

export interface Usage {
  monthly_limit: number;
  used: number;
  reserved: number;
  available: number;
}

export interface ConsentEvent {
  id: number;
  purpose: ConsentPurpose;
  decision: ConsentDecision;
  policy_version: string;
  occurred_at: string;
  media_upload_id?: string;
}

export interface NewProjectInput {
  title: string;
  photo_upload_id: string;
  voice_reference_id?: string;
  prompt_upload_id?: string;
  prompt_text: string;
  rights_confirmed: boolean;
  /** Silent clips only. With a voice, the server measures the speech. */
  duration_seconds?: number;
  speaker_hint?: string;
}

export interface AttemptInput {
  prompt_text: string;
  duration_seconds?: number;
}

export interface Queued {
  memory_project_id: string;
  video_generation_id: string;
  status: GenerationStatus;
}
