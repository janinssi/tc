# API contract used by the app

Paths follow section 08, under `/api/v1`. Types are in `packages/core/src/types.ts`; calls are in
`packages/api-client/src/http.ts`. The server is in `backend/`. The document does not define every payload, so these are **proposals to confirm**:

| Topic | What the app does |
|---|---|
| Auth | `POST /register` and `/sessions` return `{ token, user }` |
| Request key | `Idempotency-Key` header on project and attempt creation |
| Presign | returns `{ upload_id, url, headers? }`; the app PUTs the file without the API token |
| Errors | `{ "code": "..." }`, codes listed in `packages/api-client/src/api.ts` |
| Playback | `GET /video-generations/{id}/video` returns `{ url, poster_url, script_text, duration_seconds, ai_generated }` |
| Projects | include `photo_url`, `attempts_used`, `attempts_remaining`, `latest`, `selected` |

## Gaps in the design document
- Voice consent should be tied to speaker and sample, but `consent_events` has no column for it. The app sends `media_upload_id`.
- "Identify the speaker" has no field. The app sends an optional `speaker_hint`.
- Six tables, but content reports need a review service or a seventh table (noted in 8.4).
- Silent clips need `duration_seconds` on the first request as well as on retries.
- No endpoint returns the account-deletion status without a session other than the receipt; define its lifetime.
