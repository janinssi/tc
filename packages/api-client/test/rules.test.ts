// Section 06 "What should be demonstrated" and section 10 rules, against the demo backend.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import test from 'node:test';
import { ApiError, createMockApi } from '../src';

async function setup() {
  let clock = Date.parse('2026-12-10T10:00:00Z');
  const store = new Map<string, string>();
  const api = createMockApi({
    storage: { getItem: async (k) => store.get(k) ?? null, setItem: async (k, v) => void store.set(k, v) },
    hash: async (v) => createHash('sha256').update(v).digest('hex'),
    uuid: randomUUID,
    now: () => clock,
    shouldFail: (p) => p.includes('[fail]'),
  });
  const finish = () => (clock += 30_000);
  const anna = await api.register('anna@example.com', 'password-1', 'en');
  await api.recordConsent('storage', 'grant');
  await api.recordConsent('ai_processing', 'grant');
  const photo = await api.upload('photo', { uri: 'file:///p.jpg', mimeType: 'image/jpeg', size: 1000 });
  const input = { title: 'Christmas 1985', photo_upload_id: photo.upload_id, prompt_text: 'Gentle smile', rights_confirmed: true };
  return { api, anna, input, finish };
}

const code = (expected: string) => (e: unknown) => e instanceof ApiError && e.code === expected;

test('a resent request creates one project, one attempt and one reservation', async () => {
  const { api, input } = await setup();
  const [a, b] = await Promise.all([api.createProject(input, 'k1'), api.createProject(input, 'k1')]);
  assert.deepEqual(a, b);
  assert.equal((await api.listProjects()).length, 1);
  assert.equal((await api.getUsage()).reserved, 1);
  await assert.rejects(api.createProject({ ...input, prompt_text: 'other' }, 'k1'), code('idempotency_mismatch'));
});

test('another account cannot reach the video or the photo link', async () => {
  const { api, input, finish } = await setup();
  const first = await api.createProject(input, 'k1');
  finish();
  await api.register('john@example.com', 'password-2', 'en');
  await assert.rejects(api.getPlayback(first.video_generation_id), code('not_found'));
  await assert.rejects(api.getProject(first.memory_project_id), code('not_found'));
  assert.deepEqual(await api.listMemories(), []);
});

test('one selection per project; a failed replacement keeps it and returns the credit', async () => {
  const { api, input, finish } = await setup();
  const one = await api.createProject(input, 'k1');
  const id = one.memory_project_id;
  await assert.rejects(api.selectVideo(id, one.video_generation_id), code('not_ready'));
  await assert.rejects(api.createAttempt(id, { prompt_text: 'again' }, 'k0'), code('attempt_active'));
  finish();
  const two = await api.createAttempt(id, { prompt_text: 'Laughing together' }, 'k2');
  finish();
  await Promise.all([api.selectVideo(id, one.video_generation_id), api.selectVideo(id, two.video_generation_id)]);
  assert.equal((await api.listMemories()).length, 1);
  await api.createAttempt(id, { prompt_text: '[fail]' }, 'k3');
  finish();
  assert.equal((await api.listMemories())[0]!.video_generation_id, two.video_generation_id);
  const usage = await api.getUsage();
  assert.deepEqual([usage.used, usage.reserved, usage.available], [2, 0, 8]);
});

test('attempt six is refused before any charge; ready previews remain', async () => {
  const { api, input, finish } = await setup();
  const { memory_project_id: id } = await api.createProject(input, 'k1');
  finish();
  for (let n = 2; n <= 5; n++) {
    await api.createAttempt(id, { prompt_text: n === 3 ? '[fail]' : 'x' }, `k${n}`);
    finish();
  }
  await assert.rejects(api.createAttempt(id, { prompt_text: 'x' }, 'k6'), code('attempt_limit'));
  assert.equal((await api.getUsage()).used, 4);
  assert.equal((await api.listAttempts(id)).filter((a) => a.status === 'ready').length, 4);
});

test('deleting a project removes the gallery card and playback', async () => {
  const { api, input, finish } = await setup();
  const one = await api.createProject(input, 'k1');
  finish();
  await api.selectVideo(one.memory_project_id, one.video_generation_id);
  await api.deleteProject(one.memory_project_id);
  assert.deepEqual(await api.listMemories(), []);
  await assert.rejects(api.getPlayback(one.video_generation_id), code('not_found'));
  assert.equal((await api.getUsage()).used, 1, 'deleting does not refund a used credit');
});

test('withdrawn voice or AI permission blocks new generation', async () => {
  const { api, input, finish } = await setup();
  const voice = await api.upload('voice_reference', { uri: 'file:///v.m4a', mimeType: 'audio/m4a', size: 500 });
  const withVoice = { ...input, voice_reference_id: voice.upload_id };
  await assert.rejects(api.createProject(withVoice, 'k1'), code('consent_voice'));
  await api.recordConsent('voice_synthesis', 'grant', voice.upload_id);
  const one = await api.createProject(withVoice, 'k1');
  finish();
  await api.recordConsent('voice_synthesis', 'withdraw');
  await assert.rejects(api.createAttempt(one.memory_project_id, { prompt_text: 'x' }, 'k2'), code('consent_voice'));
  await api.recordConsent('ai_processing', 'withdraw');
  await assert.rejects(api.createAttempt(one.memory_project_id, { prompt_text: 'x' }, 'k3'), code('consent_ai'));
});

test('uploads need storage permission and a supported file', async () => {
  const { api } = await setup();
  await assert.rejects(api.upload('photo', { uri: 'x', mimeType: 'image/gif', size: 1 }), code('file_type'));
  await api.recordConsent('storage', 'withdraw');
  await assert.rejects(api.upload('photo', { uri: 'x', mimeType: 'image/png', size: 1 }), code('consent_storage'));
});
