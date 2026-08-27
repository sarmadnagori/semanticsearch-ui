# Document Q&A — Frontend Build Spec

**For:** a coding agent building this from scratch
**Deliverable:** a Vite + React single-page app, deployable to Vercel
**Backend:** already exists and is not to be modified. Treat the API below as fixed.

---

## 1. Hard constraints

These are not negotiable. Violating any of them means the build is wrong.

1. **Do not modify any backend code.** The API contract in §3 is fixed. If something seems missing, work around it or note it as a v2 item — do not propose backend changes.
2. **Vite + React.** No Next.js. No server-side rendering. The build output must be static files.
3. **New project directory, separate from the backend repo.** Nothing in the backend repo is touched.
4. **No component library** (no MUI, Chakra, Ant). Plain CSS or Tailwind only. The app is two screens; a component library is more machinery than the job needs.
5. **The API base URL comes from an environment variable**, never hardcoded. Use `VITE_API_BASE_URL`, read via `import.meta.env.VITE_API_BASE_URL`. Provide a `.env.example` with a localhost default.

---

## 2. What this app is

A person uploads their own documents — manuals, contracts, reports — and asks questions about them. The system answers **only** from those documents. When the documents don't cover the question, it says so rather than guessing.

That last behaviour is the product. It is not an error state and must never be styled as one.

The audience is technical but not necessarily developers: engineers, ops staff, people who own a pile of PDFs. They need to trust the answers, which means **they must be able to see where each answer came from.**

---

## 3. API contract

Base URL from `VITE_API_BASE_URL`. All endpoints are on the same origin as each other.

### 3.1 `POST /ask` — ask a question

**The question goes in the query string, not the body.** This is unusual; do not send JSON.

```
POST {BASE}/ask?q=<url-encoded question>
```

No request body. No `Content-Type` needed.

**200 response:**

```json
{
  "query": "what torque for DC connector terminals",
  "reply": "The recommended torque for all DC connector terminals is 2.5 Newton metres.",
  "score": 0.6411206581882900,
  "top3": [
    {
      "text": "Section 2 — Fault Codes\nFault code 002 indicates...",
      "score": 0.6411206581882900,
      "document_name": "inverter_manual.pdf",
      "chunk_index": 2
    }
  ]
}
```

| Field | Type | Notes |
|---|---|---|
| `query` | string | echoes the question |
| `reply` | string | the answer, or a refusal |
| `score` | float | similarity score of the best-matching chunk, 0–1 |
| `top3` | array | 0 or 3 items (see below) |

Each item in `top3`:

| Field | Type | Notes |
|---|---|---|
| `text` | string | the raw chunk. May contain `\n`. May begin mid-sentence — chunks overlap by design. |
| `score` | float | 0–1 |
| `document_name` | string | original filename, e.g. `inverter_manual.pdf` |
| `chunk_index` | int | 0-based position within that document |

**Two different refusal shapes. Handle both.**

*Shape A — threshold refusal.* Nothing retrieved scored above the internal threshold (0.43). The model was never called.

```json
{ "query": "...", "reply": "I don't know", "score": 0.31, "top3": [] }
```

Note: `top3` is **empty**, and `reply` has **no trailing period**.

*Shape B — model refusal.* Retrieval passed the threshold, the model was called, and the model judged the retrieved text insufficient.

```json
{ "query": "...", "reply": "I don't know.", "score": 0.52, "top3": [ ...3 items... ] }
```

Note: `top3` **is populated**, and `reply` **has a trailing period**.

**Detection rule:** treat the reply as a refusal if, after trimming whitespace and any trailing period, it equals `I don't know` (case-insensitive). Do not match on `includes()` — a legitimate answer could contain that phrase.

**Errors:** `422` if `q` is missing. Any 5xx is a server fault — show a generic retry message.

---

### 3.2 `POST /documents` — upload a file

Multipart form. The field name is exactly `file`.

```
POST {BASE}/documents
Content-Type: multipart/form-data
file: <the file>
```

**200:**

```json
{ "chunks_stored": 7 }
```

**400** — two distinct cases, both returning:

```json
{ "detail": "<message>" }
```

The two messages are:

- `File is not valid UTF-8 text. Supported: .txt, .pdf, .docx` — the file is binary (image, zip, etc.)
- `No text could be extracted. The file may be a scanned image requiring OCR.` — the file was readable but produced no text, typically a scanned PDF

**Display the `detail` string verbatim.** These messages were written to tell the user their next action. Do not replace them with "Upload failed."

**Accepted extensions:** `.txt`, `.pdf`, `.docx`. Set the file input's `accept` attribute accordingly, but still handle 400s — the extension is not the only thing that can be wrong.

**Overwrite behaviour:** uploading a file whose name matches one already indexed **deletes and replaces** all its chunks. Warn the user before re-uploading a name they've already used this session.

**Latency:** ingestion embeds each chunk sequentially. A 20-page PDF can take 30–60 seconds. The UI must stay responsive and show progress.

---

### 3.3 `GET /search` — retrieval only

```
GET {BASE}/search?q=<url-encoded query>
```

Returns `{ "query": "...", "top3": [ ...same Hit shape... ] }`.

No model call, no threshold, no answer. Not needed for v1 — listed only so you know it exists.

---

### 3.4 Endpoints that do NOT exist

Do not call these. Do not assume them.

- No `GET /documents` — there is no way to list what is already indexed. The frontend must track uploads in local component state for the current session only.
- No delete endpoint.
- No conversation history endpoint. Each `/ask` is independent; the backend has no memory between questions.

---

## 4. CORS

The backend owner will add CORS middleware. If requests fail in the browser with a CORS error while the same request succeeds in `curl`, that is a backend configuration issue, not a frontend bug — report it rather than working around it with a proxy.

---

## 5. Layout

Single screen. Centred column, max-width around 720px, generous vertical rhythm.

```
┌──────────────────────────────────────────────┐
│                                              │
│              Document Q&A                    │   ← title, centred
│      Answers from your documents only        │   ← one-line subtitle
│                                              │
│   ┌────────────────────────────────────┐     │
│   │                                    │     │
│   │        conversation area           │     │   ← scrolls; empty state
│   │                                    │     │      when nothing yet
│   │                                    │     │
│   └────────────────────────────────────┘     │
│                                              │
│   ┌────────────────────────────────────┐     │
│   │ [+]  Ask about your documents  [→] │     │   ← input row
│   └────────────────────────────────────┘     │
│   inverter_manual.pdf · 7 chunks             │   ← indexed-this-session chips
│                                              │
└──────────────────────────────────────────────┘
```

Before the first upload, the conversation area shows an empty state. After, it shows the exchange.

---

## 6. Behaviours

### 6.1 The input

- Textarea, auto-growing to a max of ~5 lines, then scrolls.
- **Enter sends. Shift+Enter inserts a newline.**
- Empty or whitespace-only input does nothing — no request, no error.
- While a request is in flight: input disabled, send button shows a loading state.
- After a response arrives: input re-enabled and refocused.

### 6.2 The `+` button

- Sits at the left of the input row. Opens a native file picker with `accept=".txt,.pdf,.docx"`.
- Multiple files may be selected; upload them **sequentially**, not in parallel. The backend embeds chunk by chunk and concurrent uploads will queue badly.
- While uploading, show the filename with a progress indicator inside the conversation area — uploads are events in the conversation, not a separate panel.
- **On 200:** `inverter_manual.pdf — 7 chunks indexed`
- **On 400:** show the `detail` string verbatim, with the filename.
- **On network failure:** `Couldn't reach the server. Check your connection and try again.`
- If the filename matches one uploaded earlier in this session, confirm first: *"Replace inverter_manual.pdf? Its existing content will be removed."*

### 6.3 Asking a question

1. Append the user's question to the conversation immediately.
2. Show a thinking indicator.
3. `POST /ask?q=<encoded>`.
4. Replace the indicator with the answer.

Encode the question with `encodeURIComponent`. Questions will contain `?`, `&`, and apostrophes.

### 6.4 Rendering an answer

Three parts, in order:

**The reply text.** Plain text; preserve newlines. The backend does not return markdown — do not run it through a markdown renderer.

**The score.** A small, quiet badge showing the top similarity score to two decimals. Not a progress bar, not a colour-coded traffic light. It is a diagnostic detail, not a headline.

**Sources.** A collapsed disclosure: `Sources (3)`. Expanded, each source shows:

```
inverter_manual.pdf · chunk 2 · 0.64
"Section 2 — Fault Codes. Fault code 002 indicates a grid…"
```

Chunk text can be long. Clamp to ~3 lines with an expand affordance.

**Sources are the most important element on this page.** They are what makes the answers verifiable and what distinguishes this from a chatbot. Give them real design attention — do not bury them in a hairline-grey `<details>` tag as an afterthought.

### 6.5 Refusals

When the detection rule in §3.1 matches:

- Render the message as an ordinary assistant turn, **not** as an error. No red, no warning icon, no alert styling.
- Replace the bare `I don't know` with something that gives direction: *"That isn't covered by the documents you've uploaded."*
- If `top3` is non-empty (Shape B), still show the sources. The user can see what was retrieved and judge for themselves.
- If `top3` is empty (Shape A), show the score with a quiet note that nothing scored high enough to use.

The tone is matter-of-fact. This is the system working correctly.

### 6.6 Empty state

Before anything is uploaded, the conversation area shows an invitation to act, not a mood:

> Upload a document to get started. Supports .txt, .pdf, and .docx.

Questions asked before any upload will return a refusal, which is correct behaviour and needs no special handling.

### 6.7 Session document list

Below the input, show chips for files indexed during this session: `inverter_manual.pdf · 7 chunks`.

**Be honest about the limitation.** There is no backend list endpoint, so this reflects only this browser session. Documents indexed previously, or by someone else, are still searchable but will not appear here. Do not imply the list is complete.

---

## 7. Design direction

The design decisions are yours. What follows is the brief, not a template.

**Ground it in the subject.** This is a tool for people who work with technical documents — manuals, specifications, contracts. Its distinguishing quality is *citation*: every claim traces to a named file and a numbered chunk. That is the idea the design should be built around. The reference apparatus of technical documentation — figure numbers, clause references, marginalia, the way a specification points at itself — is a richer place to look than a generic chat UI.

**Avoid the defaults.** Do not produce: cream background with high-contrast serif and terracotta accent; near-black with a single acid accent; or a broadsheet layout with hairline rules and zero border-radius. These appear regardless of subject and read as templated.

**Spend boldness in one place.** The sources display is the natural candidate — it is the element that carries the product's actual argument. Keep everything around it disciplined.

**Typography.** Pair a display face and a body face deliberately. Chunk text is quoted source material and should be typographically distinct from the model's answer — the reader must never be unsure which they are looking at.

**Quality floor, unannounced:** responsive to mobile, visible keyboard focus states, `prefers-reduced-motion` respected, sufficient contrast.

**Copy.** Active voice, sentence case, no filler. Buttons say what happens. Errors say what went wrong and what to do about it. Never apologise in an error message.

---

## 8. Structure and quality

- Small components, one job each. At minimum: `App`, `MessageList`, `Message`, `Sources`, `InputRow`, `DocumentChips`.
- All API calls in a single `src/api.js` module. Nothing else does `fetch`. If the endpoints change, exactly one file changes.
- Every request handles three outcomes: success, HTTP error with a `detail` body, and network failure. No unhandled promise rejections.
- No `localStorage` or `sessionStorage`. React state only.
- No TypeScript unless you keep it strict and complete — partial typing is worse than none.

**Deliverables:**

```
src/
  api.js
  App.jsx
  components/
  styles
.env.example
README.md      ← how to run locally, how to deploy to Vercel, what VITE_API_BASE_URL must be set to
```

---

## 9. Acceptance test

The build is done when, against a running backend:

1. Upload `inverter_manual.pdf` → `7 chunks indexed` (or similar count), chip appears.
2. Ask *"what torque for DC connector terminals"* → answer mentions 2.5 Newton metres, score badge shows ~0.64, `Sources (3)` expands to three chunks with filenames and indices.
3. Ask *"what is the capital of France"* → refusal, styled as a normal turn, not an error.
4. Upload a scanned PDF with no text layer → the OCR message shown verbatim, no crash.
5. Upload a `.png` → the UTF-8 message shown verbatim, no crash.
6. Re-upload the same filename → confirmation prompt before proceeding.
7. Enter sends; Shift+Enter adds a newline; empty input does nothing.
8. Resize to 375px wide → everything usable.
9. `npm run build` succeeds and the output runs from a static server.

---

## 10. Explicitly out of scope for v1

Note these in the README; do not build them.

- Listing or deleting indexed documents (no backend endpoints)
- Conversation memory across questions (backend is stateless)
- Authentication
- Streaming responses (backend returns complete responses only)
- OCR for scanned documents
- Markdown rendering of replies
