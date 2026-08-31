# Document Q&A

A small single-page app for asking questions about your own uploaded documents.
Answers are grounded in retrieved chunks and every answer shows exactly which
document and chunk it came from. Vite + React, no component library, no backend
code in this repo.

## Running locally

```bash
npm install
cp .env.example .env
# edit .env and set VITE_API_BASE_URL to your backend
npm run dev
```

`VITE_API_BASE_URL` must point at a running instance of the backend (see
`/docs` on that server for the live API surface). The app talks to `POST /ask`,
`POST /documents`, `GET /documents`, and `DELETE /documents/{name}`; `/search`
exists on the backend but isn't used by this UI.

## Building

```bash
npm run build
npm run preview   # serves the static dist/ output locally
```

`npm run build` produces static files in `dist/` — no server-side rendering,
deployable to any static host.

## Deploying to Vercel

1. Import this repo into Vercel as a new project (framework preset: Vite).
2. Set the environment variable `VITE_API_BASE_URL` in the Vercel project
   settings to your backend's public URL (e.g. `https://sarmad-rag.duckdns.org`).
3. Build command `npm run build`, output directory `dist` (Vercel's Vite
   preset sets these automatically).

If requests fail in the browser with a CORS error while the same request
succeeds from `curl`, that's a backend CORS configuration issue — this app
does not (and should not) proxy around it.

## API contract this UI assumes

- `POST /ask?q=<question>` — question is a **query param**, no request body.
  Two refusal shapes are both handled (see `src/api.js` `isRefusal` and
  `src/components/Message.jsx`): a threshold refusal with empty `top3` and no
  trailing period, and a model refusal with populated `top3` and a trailing
  period.
- `POST /documents` — multipart upload, field name `file`. `400` responses
  return `{ "detail": "..." }` and that string is shown to the user verbatim.
- `GET /documents` — returns a **bare array** of `{ document_name, chunk_count }`,
  sorted by name. The list is **global** (every document in the index, regardless
  of who uploaded it), so the UI copy avoids possessives — "Indexed documents",
  not "your documents". The chip row is fetched on mount and refetched after
  every successful upload and delete; it is never patched optimistically.
- `DELETE /documents/{name}` — name is URL-encoded in the path. `200` returns
  `{ deleted, chunks_deleted }`; `404` (`{ "detail": "Document not found" }`)
  is treated as "already gone" — the UI refetches and carries on.
- `GET /search` — exists on the backend, not used by this UI.

All network calls live in `src/api.js`. Nothing else in the app calls `fetch`.

## Out of scope

These are backend limitations, not oversights — noted here rather than worked
around, per the brief:

- **No conversation memory.** Each `/ask` call is independent; there's no
  conversation-history endpoint, so follow-up questions get no prior context.
- **No authentication.**
- **No streaming.** `/ask` and `/documents` both return complete responses;
  the UI shows a thinking/indexing indicator rather than partial output.
- **No OCR.** Scanned PDFs with no text layer return a 400 from `/documents`
  with a message telling the user why; the UI surfaces that message verbatim
  and does not attempt OCR.
- **No markdown rendering.** The backend returns plain text replies; newlines
  are preserved, nothing is parsed as markdown.

### Later ideas (not built, just noted)

- Upload progress in this UI is an indeterminate indicator, since the backend
  doesn't report per-chunk embedding progress. A streaming or polling
  progress endpoint would let this become a real percentage.
- Renaming a document — there's no endpoint; the path is re-upload under the
  new name and delete the old one.
