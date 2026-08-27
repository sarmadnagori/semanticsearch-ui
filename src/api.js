// Every network call in the app goes through this file. If the API
// contract changes, this is the only file that should need to change.

const BASE_URL = import.meta.env.VITE_API_BASE_URL;

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/**
 * Ask a question. The backend takes the question as a query param, not a
 * JSON body — see frontend-spec.md §3.1.
 *
 * Returns one of:
 *   { ok: true, data: { query, reply, score, top3 } }
 *   { ok: false, kind: 'network' }
 *   { ok: false, kind: 'server' }              — 5xx or an unparseable 2xx body
 *   { ok: false, kind: 'http', status, detail } — 4xx with a detail body
 */
export async function askQuestion(question) {
  const url = `${BASE_URL}/ask?q=${encodeURIComponent(question)}`;

  let response;
  try {
    response = await fetch(url, { method: 'POST' });
  } catch {
    return { ok: false, kind: 'network' };
  }

  if (!response.ok) {
    if (response.status >= 500) {
      return { ok: false, kind: 'server' };
    }
    const body = await readJson(response);
    return { ok: false, kind: 'http', status: response.status, detail: body?.detail };
  }

  const data = await readJson(response);
  if (!data) {
    return { ok: false, kind: 'server' };
  }
  return { ok: true, data };
}

/**
 * Upload a document for indexing. Multipart, field name "file" — see
 * frontend-spec.md §3.2.
 *
 * Returns one of:
 *   { ok: true, data: { chunks_stored } }
 *   { ok: false, kind: 'network' }
 *   { ok: false, kind: 'server' }
 *   { ok: false, kind: 'http', status, detail }
 */
export async function uploadDocument(file) {
  const url = `${BASE_URL}/documents`;
  const formData = new FormData();
  formData.append('file', file);

  let response;
  try {
    response = await fetch(url, { method: 'POST', body: formData });
  } catch {
    return { ok: false, kind: 'network' };
  }

  if (!response.ok) {
    if (response.status >= 500) {
      return { ok: false, kind: 'server' };
    }
    const body = await readJson(response);
    return { ok: false, kind: 'http', status: response.status, detail: body?.detail };
  }

  const data = await readJson(response);
  if (!data) {
    return { ok: false, kind: 'server' };
  }
  return { ok: true, data };
}

/**
 * Detects both refusal shapes described in frontend-spec.md §3.1: trim
 * whitespace and any trailing period, compare case-insensitively. Deliberately
 * not an includes() check — a real answer could legitimately contain the phrase.
 */
export function isRefusal(reply) {
  const normalized = reply.trim().replace(/\.+$/, '').toLowerCase();
  return normalized === "i don't know";
}
