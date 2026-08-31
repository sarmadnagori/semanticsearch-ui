# Document Q&A — Frontend Build Spec

**Version:** 2 — updated after v1 shipped. Changes from v1 are marked **[NEW in v2]**.
**For:** a coding agent extending the existing app
**Deliverable:** a Vite + React single-page app, deployed to Vercel at `https://sarmaddocqa-ui.vercel.app`
**Backend:** live at `https://sarmad-rag.duckdns.org`. Already exists and is not to be modified. Treat the API below as fixed.

**If you are picking this up mid-project:** v1 is built and working. `src/api.js`, `App.jsx`, and components `MessageList`, `Message`, `Sources`, `InputRow`, `DocumentChips` already exist. Read them before changing anything, and follow the patterns and design language already there rather than reinventing. The work outstanding is §3.4, §3.5, and §6.7.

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

### 3.4 `GET /documents` — list indexed documents **[NEW in v2]**

```
GET {BASE}/documents
```

Returns a **bare array**, not an object wrapping one. Sorted by name.

```json
[
  { "document_name": "inverter_manual.pdf", "chunk_count": 5 },
  { "document_name": "maintenance_contract.docx", "chunk_count": 2 }
]
```

| Field | Type | Notes |
|---|---|---|
| `document_name` | string | the filename as uploaded |
| `chunk_count` | int | how many chunks are stored for it |

**An empty array is a normal state**, not an error. It means nothing is indexed yet.

**`chunk_count` is not document size.** It reflects how the splitter divided the text — a long document with few natural break points can produce fewer chunks than a short one. Do not present it as a proxy for length, pages, or file size.

**The list is global.** It returns every document in the index regardless of who uploaded it. There is no per-user filtering and no concept of ownership. UI copy must not imply the list belongs to the current user — no "your documents", no "my files".

---

### 3.5 `DELETE /documents/{name}` — remove a document **[NEW in v2]**

The filename goes in the path and must be URL-encoded. Names contain dots and may contain spaces.

```
DELETE {BASE}/documents/inverter_manual.pdf
```

**200:**

```json
{ "deleted": "inverter_manual.pdf", "chunks_deleted": 5 }
```

**404** — no document by that name is indexed:

```json
{ "detail": "Document not found" }
```

**This is permanent.** The chunks and their embeddings are removed. The backend never stored the original file, so the only route back is the user re-uploading it. The UI must say so before deleting, not after.

---

### 3.6 Endpoints that do NOT exist

Do not call these. Do not assume them.

- No conversation history endpoint. Each `/ask` is independent; the backend has no memory between questions.
- No endpoint to retrieve or download an uploaded file. Only the extracted chunks are stored.
- No authentication endpoints. The API is open.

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
- If the filename matches one already in the list from `GET /documents`, confirm first: *"Replace inverter_manual.pdf? Its existing content will be removed."* **[CHANGED in v2]** — v1 could only check the current session; this check now covers everything indexed.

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

### 6.7 Document list **[CHANGED in v2]**

In v1 this was session-only state with a caveat that it was incomplete. **That is now wrong and must be removed** — `GET /documents` returns the real index.

Below the input, show a chip per indexed document: `inverter_manual.pdf · 5 chunks`.

**Fetching**
- Fetch on mount.
- Refetch after every successful upload and every successful delete. Do not patch the local array optimistically — the backend is the source of truth, and an upload that replaced an existing document changes that document's chunk count too.
- While the first fetch is in flight, do not flash an empty state. A brief neutral placeholder or nothing at all is better than showing "no documents" and then contradicting it.
- If the fetch fails, the rest of the app must keep working. Asking and uploading do not depend on this list.

**Deleting**
- Each chip gets a delete affordance. It should be discoverable but not so prominent that it competes with the chip's primary job of showing what is indexed.
- Confirm before deleting. Name the document and state that it cannot be undone: *"Delete inverter_manual.pdf? Its 5 chunks will be removed from the index. This can't be undone."*
- On success, refetch the list.
- On 404, the document was already gone — refetch and carry on rather than showing an error. Another tab or user may have removed it.

**Empty list**
No documents indexed is a normal starting state. It should reinforce the empty state in §6.6, not compete with it — do not render an empty chip row, a "0 documents" counter, or an error.

**Copy**
The list is global (§3.4). Avoid possessives. "Indexed documents", not "Your documents".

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

**[NEW in v2]**

10. On load with documents indexed → chips reflect what `GET /documents` returns, matching `curl https://sarmad-rag.duckdns.org/documents`.
11. Upload a new file → chip list refetches and includes it, with the correct chunk count.
12. Re-upload an existing filename → confirmation prompt fires, and afterwards that document's chunk count updates rather than a duplicate chip appearing.
13. Delete a document → confirmation names the file and says it can't be undone; on confirm the chip disappears and the list refetches.
14. Delete a document, then ask a question it was the only source for → refusal. Deletion actually removed it from retrieval.
15. With an empty index → no chip row, no "0 documents", no error; the §6.6 empty state stands alone.
16. Kill the network and reload → the ask and upload UI still render. A failed document-list fetch does not take the app down.

---

## 10. Explicitly out of scope for v1

Note these in the README; do not build them.

- Conversation memory across questions (backend is stateless)
- Any notion of document ownership or per-user filtering (the index is global)
- Recovering a deleted document (originals are not stored server-side)
- Renaming a document (no endpoint; re-upload under a new name and delete the old)
- Authentication
- Streaming responses (backend returns complete responses only)
- OCR for scanned documents
- Markdown rendering of replies
