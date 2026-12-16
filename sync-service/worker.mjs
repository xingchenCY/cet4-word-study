const maxEntries = 20000;
const maxChanges = 512;
const maxBytes = 2 * 1024 * 1024;
const requestTooLarge = Symbol("request too large");
const progressLimit = Symbol("progress limit");
const defaultOrigin = "https://xingchency.github.io";
const codePattern = /^Bearer ([a-z0-9_-]{43})$/i;
const wordPattern = /^[a-z0-9][a-z0-9 .'-]{0,63}$/i;
const operationPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const datePattern = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

function json(body, status = 200, headers = {}) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store, private", ...headers } });
}

function validDate(value) {
  if (value === null) return true;
  if (typeof value !== "string" || !datePattern.test(value)) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function validTime(value) {
  return Number.isFinite(value) && value >= 0 && value <= 8.64e15;
}

function normalizeEntry(entry) {
  if (!entry || !["full", "common", "pdf", "graduate", "lianlian"].includes(entry.book) ||
      typeof entry.word !== "string" || !wordPattern.test(entry.word) ||
      !["known", "review", "clear"].includes(entry.mark) ||
      !validTime(entry.at) || !validDate(entry.doneDate)) return null;

  const normalized = {
    book: entry.book, word: entry.word, mark: entry.mark, at: entry.at, doneDate: entry.doneDate
  };
  if (entry.mark === "review") {
    const review = entry.review;
    if (!review || !validTime(review.addedAt) || !validTime(review.lastReviewedAt) ||
        !Number.isSafeInteger(review.attempts) || review.attempts < 1) return null;
    normalized.review = {
      addedAt: review.addedAt, lastReviewedAt: review.lastReviewedAt, attempts: review.attempts
    };
  }
  return normalized;
}

function normalizeRequest(body) {
  if (!body || !Number.isSafeInteger(body.since) || body.since < 0 ||
      !Array.isArray(body.seed) || body.seed.length > maxEntries ||
      !Array.isArray(body.changes) || body.changes.length > maxChanges) return null;

  const seed = body.seed.map(normalizeEntry);
  const changes = body.changes.map(change => {
    const entry = normalizeEntry(change);
    return entry && typeof change.opId === "string" && operationPattern.test(change.opId)
      ? { opId: change.opId.toLowerCase(), entry }
      : null;
  });
  return seed.includes(null) || changes.includes(null) ? null : { since: body.since, seed, changes };
}

async function readBody(request) {
  if (Number(request.headers.get("Content-Length")) > maxBytes) throw requestTooLarge;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let total = 0;
  let body = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return body + decoder.decode();
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw requestTooLarge;
      }
      body += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

async function objectName(code) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code));
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    const allowedOrigin = env.ALLOWED_ORIGIN || defaultOrigin;
    const headers = { Vary: "Origin" };
    if (origin && origin !== allowedOrigin) return json({ error: "origin_not_allowed" }, 403, headers);
    if (origin) headers["Access-Control-Allow-Origin"] = allowedOrigin;

    const path = new URL(request.url).pathname;
    if (path === "/health" && request.method === "GET") return json({ ok: true }, 200, headers);
    if (path !== "/v1/sync") return json({ error: "not_found" }, 404, headers);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: {
        ...headers,
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Authorization, Content-Type",
        "Cache-Control": "no-store, private"
      } });
    }
    if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, { ...headers, Allow: "POST, OPTIONS" });

    const code = codePattern.exec(request.headers.get("Authorization") || "")?.[1];
    if (!code) return json({ error: "invalid_sync_code" }, 401, headers);

    let body;
    try {
      body = await readBody(request);
    } catch (error) {
      if (error === requestTooLarge) return json({ error: "request_too_large" }, 413, headers);
    }
    if (!body) return json({ error: "invalid_sync_request" }, 400, headers);

    try {
      const name = await objectName(code);
      const progress = env.PROGRESS.get(env.PROGRESS.idFromName(name));
      const response = await progress.fetch("https://progress.internal/sync", {
        method: "POST",
        body
      });
      return new Response(response.body, { status: response.status, headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store, private",
        ...headers
      } });
    } catch {
      return json({ error: "sync_unavailable" }, 503, headers);
    }
  }
};

export class Progress {
  constructor(state) {
    this.storage = state.storage;
    this.sql = state.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY, revision INTEGER NOT NULL, entries INTEGER NOT NULL)");
    this.sql.exec("INSERT OR IGNORE INTO settings VALUES (1, 0, 0)");
    this.sql.exec(`CREATE TABLE IF NOT EXISTS progress (
      book TEXT NOT NULL, word TEXT NOT NULL, data TEXT NOT NULL, done_date TEXT, revision INTEGER NOT NULL,
      PRIMARY KEY (book, word)
    )`);
    this.sql.exec("CREATE INDEX IF NOT EXISTS progress_revision ON progress (revision)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS applied_operations (id TEXT PRIMARY KEY)");
  }

  async fetch(request) {
    let payload;
    try {
      payload = normalizeRequest(await request.json());
    } catch {
      return json({ error: "invalid_sync_request" }, 400);
    }
    if (!payload) return json({ error: "invalid_sync_request" }, 400);
    const { since, seed, changes } = payload;
    try {
      return json(this.storage.transactionSync(() => this.apply(since, seed, changes)));
    } catch (error) {
      if (error === progressLimit) return json({ error: "progress_limit" }, 400);
      return json({ error: "sync_unavailable" }, 503);
    }
  }

  apply(since, seed, changes) {
    const sql = this.sql;
    const settings = sql.exec("SELECT revision, entries FROM settings WHERE id = 1").one();
    let { revision, entries } = settings;
    for (const entry of seed) {
      const inserted = sql.exec("INSERT OR IGNORE INTO progress VALUES (?, ?, ?, ?, ?)",
        entry.book, entry.word, JSON.stringify(entry), entry.doneDate, revision + 1);
      if (inserted.rowsWritten) {
        revision += 1;
        entries += 1;
      }
    }

    for (const { opId, entry } of changes) {
      if (!sql.exec("INSERT OR IGNORE INTO applied_operations VALUES (?)", opId).rowsWritten) continue;
      const existing = sql.exec("SELECT done_date FROM progress WHERE book = ? AND word = ?",
        entry.book, entry.word).toArray()[0];
      const doneDate = existing?.done_date && (!entry.doneDate || existing.done_date > entry.doneDate)
        ? existing.done_date : entry.doneDate;
      revision += 1;
      if (!existing) entries += 1;
      sql.exec(`INSERT INTO progress VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (book, word) DO UPDATE SET data = excluded.data, done_date = excluded.done_date, revision = excluded.revision`,
      entry.book, entry.word, JSON.stringify({ ...entry, doneDate }), doneDate, revision);
    }

    if (entries > maxEntries) throw progressLimit;
    if (revision !== settings.revision) {
      sql.exec("UPDATE settings SET revision = ?, entries = ? WHERE id = 1", revision, entries);
    }
    const data = sql.exec("SELECT data FROM progress WHERE revision > ? ORDER BY revision", since).toArray();
    return { revision, entries: data.map(row => JSON.parse(row.data)) };
  }
}
