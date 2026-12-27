import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError, createHttpApi } from '../src';

test('sends the request key and token, and never sends the token to storage', async () => {
  const seen: { url: string; headers: Record<string, string> }[] = [];
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    seen.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
    if (url.endsWith('/presign')) return Response.json({ upload_id: 'UP001', url: 'https://storage.example/put' });
    if (url.endsWith('/usage')) return Response.json({ code: 'no_credits' }, { status: 402 });
    return Response.json({});
  }) as typeof fetch;
  const api = createHttpApi('https://api.example/', { fetchImpl, putFile: async (url, _uri, headers) => {
    seen.push({ url, headers });
    return { status: 204 };
  } });
  api.setToken('secret');

  await api.createProject({ title: 't', photo_upload_id: 'UP001', prompt_text: 'p', rights_confirmed: true }, 'key-1');
  await api.upload('photo', { uri: 'file:///p.jpg', mimeType: 'image/jpeg', size: 1 });
  await assert.rejects(api.getUsage(), (e) => e instanceof ApiError && e.code === 'no_credits');

  assert.equal(seen[0]!.url, 'https://api.example/api/v1/memory-projects');
  assert.equal(seen[0]!.headers['Idempotency-Key'], 'key-1');
  assert.equal(seen[0]!.headers.Authorization, 'Bearer secret');
  assert.equal(seen[2]!.url, 'https://storage.example/put');
  assert.equal(seen[2]!.headers.Authorization, undefined);
});
