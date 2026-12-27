/**
 * Stand-in for the Laravel backend so the app runs before it exists. It enforces the
 * document's ownership, consent, attempt, credit and selection rules, but it runs on the
 * device: it is NOT a security boundary and it renders no real video or speech.
 */
import {
  checkUpload,
  DEFAULT_MONTHLY_CREDITS,
  hasConsent,
  isActive,
  isEmail,
  MAX_ATTEMPTS,
  MIN_PASSWORD_LENGTH,
  POLICY_VERSION,
  type ConsentEvent,
  type GenerationStatus,
  type Locale,
  type MemoryProject,
  type NewProjectInput,
  type Profile,
  type Queued,
  type UploadKind,
  type VideoGeneration,
} from '@timecapsule/core';
import { ApiError, type TimeCapsuleApi } from './api';

export interface MockStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export interface MockOptions {
  storage: MockStorage;
  hash: (value: string) => Promise<string>;
  uuid: () => string;
  now?: () => number;
  /** Test hook: return true to make an attempt fail. */
  shouldFail?: (prompt: string) => boolean;
}

interface User extends Profile {
  password: string;
}
interface Upload {
  id: string;
  user_id: string;
  kind: UploadKind;
  uri: string;
}
interface Project {
  id: string;
  user_id: string;
  title: string;
  prompt_text: string;
  photo_upload_id: string;
  voice_reference_id: string | null;
  speaker_hint: string | null;
  created_at: string;
}
interface Attempt {
  id: string;
  user_id: string;
  memory_project_id: string;
  attempt_no: number;
  prompt_snapshot: string;
  script_text: string | null;
  duration_seconds: number;
  has_voice: boolean;
  selected_at: string | null;
  created_at: string;
  will_fail: boolean;
}
interface Db {
  users: User[];
  tokens: Record<string, string>;
  uploads: Upload[];
  projects: Project[];
  attempts: Attempt[];
  consents: (ConsentEvent & { user_id: string })[];
  requests: Record<string, { fingerprint: string; result: Queued }>;
  reports: { user_id: string; generation_id: string; reason: string }[];
  deletions: string[];
  /** Credits spent by deleted projects, like usage_entries rows that outlive them. */
  spent?: { user_id: string; month: string }[];
}

const KEY = 'timecapsule.mock.v1';

/** Seconds after submission at which each processing state begins. */
const TIMELINE: [number, GenerationStatus][] = [
  [0, 'queued'],
  [2, 'preparing'],
  [4, 'submitted'],
  [9, 'ingesting'],
  [12, 'ready'],
];

const DEMO_SCRIPT: Record<Locale, string> = {
  en: 'Happy birthday, my darling. I hope your day is filled with laughter and all the little things you love.',
  de: 'Alles Gute zum Geburtstag, mein Schatz. Ich wünsche dir einen Tag voller Lachen und all der kleinen Dinge, die du liebst.',
};
const DEMO_TRANSCRIPT: Record<Locale, string> = {
  en: 'Make Grandma smile and wish me a happy birthday.',
  de: 'Lass Oma lächeln und mir zum Geburtstag gratulieren.',
};

export function createMockApi(options: MockOptions): TimeCapsuleApi {
  const now = options.now ?? Date.now;
  const iso = () => new Date(now()).toISOString();
  let token: string | null = null;
  let cache: Db | null = null;
  let queue: Promise<unknown> = Promise.resolve();

  /** Serialises every operation, standing in for the database transaction. */
  function tx<T>(work: (db: Db) => T | Promise<T>): Promise<T> {
    const run = queue.then(async () => {
      if (!cache) {
        const raw = await options.storage.getItem(KEY);
        cache = raw
          ? (JSON.parse(raw) as Db)
          : { users: [], tokens: {}, uploads: [], projects: [], attempts: [], consents: [], requests: {}, reports: [], deletions: [] };
      }
      const draft = structuredCloneSafe(cache);
      const result = await work(draft);
      await options.storage.setItem(KEY, JSON.stringify(draft));
      cache = draft;
      return result;
    });
    queue = run.catch(() => undefined);
    return run;
  }

  const fail = (code: ConstructorParameters<typeof ApiError>[0], status = 400): never => {
    throw new ApiError(code, status);
  };

  function me(db: Db): User {
    const userId = token ? db.tokens[token] : undefined;
    return db.users.find((u) => u.id === userId) ?? fail('unauthenticated', 401);
  }

  const publicProfile = ({ password: _password, ...profile }: User): Profile => profile;

  function statusOf(a: Attempt): GenerationStatus {
    const elapsed = (now() - Date.parse(a.created_at)) / 1000;
    let status: GenerationStatus = 'queued';
    for (const [at, s] of TIMELINE) if (elapsed >= at) status = s;
    return status === 'ready' && a.will_fail ? 'failed' : status;
  }

  function toGeneration(a: Attempt): VideoGeneration {
    const status = statusOf(a);
    return {
      id: a.id,
      memory_project_id: a.memory_project_id,
      attempt_no: a.attempt_no,
      status,
      prompt_snapshot: a.prompt_snapshot,
      script_text: status === 'ready' ? a.script_text : null,
      duration_seconds: a.duration_seconds,
      has_voice: a.has_voice,
      selected_at: a.selected_at,
      failure_code: status === 'failed' ? 'provider_error' : null,
      created_at: a.created_at,
    };
  }

  const uploadUri = (db: Db, uploadId: string) => db.uploads.find((u) => u.id === uploadId)?.uri ?? '';

  function ownProject(db: Db, userId: string, projectId: string): Project {
    return db.projects.find((p) => p.id === projectId && p.user_id === userId) ?? fail('not_found', 404);
  }

  function ownAttempt(db: Db, userId: string, generationId: string): Attempt {
    return db.attempts.find((a) => a.id === generationId && a.user_id === userId) ?? fail('not_found', 404);
  }

  const attemptsOf = (db: Db, projectId: string) =>
    db.attempts.filter((a) => a.memory_project_id === projectId).sort((a, b) => a.attempt_no - b.attempt_no);

  function toProject(db: Db, p: Project): MemoryProject {
    const attempts = attemptsOf(db, p.id);
    const latest = attempts.at(-1);
    const selected = attempts.find((a) => a.selected_at);
    return {
      id: p.id,
      title: p.title,
      prompt_text: p.prompt_text,
      photo_url: uploadUri(db, p.photo_upload_id),
      voice_reference_id: p.voice_reference_id,
      speaker_hint: p.speaker_hint,
      attempts_used: attempts.length,
      attempts_remaining: MAX_ATTEMPTS - attempts.length,
      latest: latest ? toGeneration(latest) : null,
      selected: selected ? toGeneration(selected) : null,
      created_at: p.created_at,
    };
  }

  /** Credits are derived from attempt state: failed attempts are released automatically. */
  function usage(db: Db, user: User) {
    const month = iso().slice(0, 7);
    let used = 0;
    let reserved = 0;
    used += (db.spent ?? []).filter((e) => e.user_id === user.id && e.month === month).length;
    for (const a of db.attempts) {
      if (a.user_id !== user.id || a.created_at.slice(0, 7) !== month) continue;
      const status = statusOf(a);
      if (status === 'ready') used += 1;
      else if (isActive(status)) reserved += 1;
    }
    return { monthly_limit: user.monthly_limit, used, reserved, available: Math.max(0, user.monthly_limit - used - reserved) };
  }

  const consentsOf = (db: Db, userId: string) => db.consents.filter((c) => c.user_id === userId);

  function startAttempt(db: Db, user: User, project: Project, prompt: string, duration: number | undefined): Attempt {
    const consents = consentsOf(db, user.id);
    if (!hasConsent(consents, 'ai_processing')) fail('consent_ai', 403);
    if (project.voice_reference_id && !hasConsent(consents, 'voice_synthesis', project.voice_reference_id)) {
      fail('consent_voice', 403);
    }
    const existing = attemptsOf(db, project.id);
    if (existing.length >= MAX_ATTEMPTS) fail('attempt_limit', 409);
    if (existing.some((a) => isActive(statusOf(a)))) fail('attempt_active', 409);
    if (usage(db, user).available < 1) fail('no_credits', 402);

    const hasVoice = Boolean(project.voice_reference_id);
    const attempt: Attempt = {
      id: options.uuid(),
      user_id: user.id,
      memory_project_id: project.id,
      attempt_no: existing.length + 1,
      prompt_snapshot: prompt,
      script_text: hasVoice ? DEMO_SCRIPT[user.locale] : null,
      duration_seconds: hasVoice ? 12 : (duration ?? 5),
      has_voice: hasVoice,
      selected_at: null,
      created_at: iso(),
      will_fail: options.shouldFail?.(prompt) ?? false,
    };
    db.attempts.push(attempt);
    return attempt;
  }

  async function idempotent(key: string, payload: unknown, work: (db: Db, user: User) => Queued): Promise<Queued> {
    const fingerprint = await options.hash(JSON.stringify(payload));
    return tx((db) => {
      const user = me(db);
      const requestKey = `${user.id}:${key}`;
      const seen = db.requests[requestKey];
      if (seen) return seen.fingerprint === fingerprint ? seen.result : fail('idempotency_mismatch', 409);
      const result = work(db, user);
      db.requests[requestKey] = { fingerprint, result };
      return result;
    });
  }

  const queued = (a: Attempt): Queued => ({ memory_project_id: a.memory_project_id, video_generation_id: a.id, status: 'queued' });

  function issueSession(db: Db, user: User) {
    const next = options.uuid();
    db.tokens[next] = user.id;
    token = next;
    return { token: next, user: publicProfile(user) };
  }

  return {
    setToken: (next) => {
      token = next;
    },

    async register(email, password, locale) {
      const address = email.trim().toLowerCase();
      if (!isEmail(address) || password.length < MIN_PASSWORD_LENGTH) fail('invalid_input', 422);
      const hashed = await options.hash(`${address}:${password}`);
      return tx((db) => {
        if (db.users.some((u) => u.email === address)) fail('email_taken', 422);
        const user: User = {
          id: options.uuid(),
          email: address,
          password: hashed,
          locale,
          monthly_limit: DEFAULT_MONTHLY_CREDITS,
          deletion_requested_at: null,
        };
        db.users.push(user);
        return issueSession(db, user);
      });
    },

    async signIn(email, password) {
      const address = email.trim().toLowerCase();
      const hashed = await options.hash(`${address}:${password}`);
      return tx((db) => {
        const user = db.users.find((u) => u.email === address && u.password === hashed);
        return user ? issueSession(db, user) : fail('invalid_credentials', 401);
      });
    },

    signOut: () =>
      tx((db) => {
        if (token) delete db.tokens[token];
        token = null;
      }),

    // The demo sends no email; it answers the same way whether or not the account exists.
    forgotPassword: async () => undefined,
    resetPassword: async () => fail('invalid_input', 422),

    getProfile: () => tx((db) => publicProfile(me(db))),
    updateProfile: (patch) =>
      tx((db) => {
        const user = me(db);
        if (patch.locale) user.locale = patch.locale;
        return publicProfile(user);
      }),

    deleteAccount: () =>
      tx((db) => {
        const user = me(db);
        const mine = (row: { user_id: string }) => row.user_id !== user.id;
        db.uploads = db.uploads.filter(mine);
        db.projects = db.projects.filter(mine);
        db.attempts = db.attempts.filter(mine);
        db.consents = db.consents.filter(mine);
        db.reports = db.reports.filter(mine);
        db.users = db.users.filter((u) => u.id !== user.id);
        for (const [t, uid] of Object.entries(db.tokens)) if (uid === user.id) delete db.tokens[t];
        for (const k of Object.keys(db.requests)) if (k.startsWith(`${user.id}:`)) delete db.requests[k];
        const receipt = options.uuid();
        db.deletions.push(receipt);
        token = null;
        return { receipt };
      }),
    accountDeletionStatus: (receipt) =>
      tx((db) => (db.deletions.includes(receipt) ? { status: 'completed' as const } : fail('not_found', 404))),

    async upload(kind, file) {
      const problem = checkUpload(kind, file.mimeType, file.size);
      if (problem) fail(problem, 422);
      return tx((db) => {
        const user = me(db);
        if (!hasConsent(consentsOf(db, user.id), 'storage')) fail('consent_storage', 403);
        const upload: Upload = { id: options.uuid(), user_id: user.id, kind, uri: file.uri };
        db.uploads.push(upload);
        return { upload_id: upload.id };
      });
    },

    transcribe: (uploadId) =>
      tx((db) => {
        const user = me(db);
        if (!db.uploads.some((u) => u.id === uploadId && u.user_id === user.id && u.kind === 'spoken_prompt')) {
          fail('not_found', 404);
        }
        if (!hasConsent(consentsOf(db, user.id), 'ai_processing')) fail('consent_ai', 403);
        return { transcript: DEMO_TRANSCRIPT[user.locale], simulated: true };
      }),

    createProject: (input: NewProjectInput, key) =>
      idempotent(key, input, (db, user) => {
        if (!input.rights_confirmed) fail('rights_required', 422);
        if (!input.prompt_text.trim() || !input.title.trim()) fail('invalid_input', 422);
        const owned = (id: string, kind: UploadKind) =>
          db.uploads.some((u) => u.id === id && u.user_id === user.id && u.kind === kind) || fail('not_found', 404);
        owned(input.photo_upload_id, 'photo');
        if (input.voice_reference_id) owned(input.voice_reference_id, 'voice_reference');
        if (input.prompt_upload_id) owned(input.prompt_upload_id, 'spoken_prompt');
        const project: Project = {
          id: options.uuid(),
          user_id: user.id,
          title: input.title.trim(),
          prompt_text: input.prompt_text.trim(),
          photo_upload_id: input.photo_upload_id,
          voice_reference_id: input.voice_reference_id ?? null,
          speaker_hint: input.speaker_hint?.trim() || null,
          created_at: iso(),
        };
        db.projects.push(project);
        return queued(startAttempt(db, user, project, project.prompt_text, input.duration_seconds));
      }),

    createAttempt: (projectId, input, key) =>
      idempotent(key, { projectId, ...input }, (db, user) => {
        const project = ownProject(db, user.id, projectId);
        if (!input.prompt_text.trim()) fail('invalid_input', 422);
        const attempt = startAttempt(db, user, project, input.prompt_text.trim(), input.duration_seconds);
        project.prompt_text = attempt.prompt_snapshot;
        return queued(attempt);
      }),

    listProjects: () =>
      tx((db) => {
        const user = me(db);
        return db.projects
          .filter((p) => p.user_id === user.id)
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .map((p) => toProject(db, p));
      }),
    getProject: (id) => tx((db) => toProject(db, ownProject(db, me(db).id, id))),
    updateProject: (id, patch) =>
      tx((db) => {
        const project = ownProject(db, me(db).id, id);
        if (patch.title?.trim()) project.title = patch.title.trim();
        if (patch.prompt_text?.trim()) project.prompt_text = patch.prompt_text.trim();
        return toProject(db, project);
      }),
    deleteProject: (id) =>
      tx((db) => {
        const user = me(db);
        const project = ownProject(db, user.id, id);
        // A ready preview stays charged; work still in progress is released.
        for (const a of attemptsOf(db, project.id)) {
          if (statusOf(a) === 'ready') (db.spent ??= []).push({ user_id: user.id, month: a.created_at.slice(0, 7) });
        }
        db.projects = db.projects.filter((p) => p.id !== project.id);
        db.attempts = db.attempts.filter((a) => a.memory_project_id !== project.id);
        // Drop source files that no other project still uses.
        const inUse = new Set(db.projects.flatMap((p) => [p.photo_upload_id, p.voice_reference_id]));
        db.uploads = db.uploads.filter((u) => u.user_id !== user.id || inUse.has(u.id));
      }),
    listAttempts: (projectId) =>
      tx((db) => {
        ownProject(db, me(db).id, projectId);
        return attemptsOf(db, projectId).map(toGeneration);
      }),
    selectVideo: (projectId, generationId) =>
      tx((db) => {
        const user = me(db);
        ownProject(db, user.id, projectId);
        const target = ownAttempt(db, user.id, generationId);
        if (target.memory_project_id !== projectId) fail('not_found', 404);
        if (statusOf(target) !== 'ready') fail('not_ready', 409);
        if (target.selected_at) return;
        for (const a of attemptsOf(db, projectId)) a.selected_at = null;
        target.selected_at = iso();
      }),

    listMemories: () =>
      tx((db) => {
        const user = me(db);
        return db.attempts
          .filter((a) => a.user_id === user.id && a.selected_at && statusOf(a) === 'ready')
          .sort((a, b) => b.selected_at!.localeCompare(a.selected_at!))
          .map((a) => {
            const p = ownProject(db, user.id, a.memory_project_id);
            return {
              memory_project_id: p.id,
              video_generation_id: a.id,
              title: p.title,
              poster_url: uploadUri(db, p.photo_upload_id),
              selected_at: a.selected_at!,
            };
          });
      }),
    getPlayback: (generationId) =>
      tx((db) => {
        const user = me(db);
        const a = ownAttempt(db, user.id, generationId);
        if (statusOf(a) !== 'ready') fail('not_ready', 409);
        const project = ownProject(db, user.id, a.memory_project_id);
        return {
          url: null,
          poster_url: uploadUri(db, project.photo_upload_id),
          script_text: a.script_text,
          duration_seconds: a.duration_seconds,
          ai_generated: true as const,
          simulated: true,
        };
      }),
    reportVideo: (generationId, reason) =>
      tx((db) => {
        const user = me(db);
        ownAttempt(db, user.id, generationId);
        db.reports.push({ user_id: user.id, generation_id: generationId, reason });
      }),

    getUsage: () => tx((db) => usage(db, me(db))),
    listConsents: () => tx((db) => consentsOf(db, me(db).id).map(({ user_id: _u, ...event }) => event)),
    recordConsent: (purpose, decision, mediaUploadId) =>
      tx((db) => {
        const user = me(db);
        const event: ConsentEvent = {
          id: (db.consents.at(-1)?.id ?? 100) + 1,
          purpose,
          decision,
          policy_version: POLICY_VERSION,
          occurred_at: iso(),
          ...(mediaUploadId ? { media_upload_id: mediaUploadId } : {}),
        };
        db.consents.push({ ...event, user_id: user.id });
        return event;
      }),
  };
}

function structuredCloneSafe<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
