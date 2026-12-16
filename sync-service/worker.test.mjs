import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import worker, { Progress } from "./worker.mjs";

const origin = "https://xingchency.github.io";
const service = "https://progress.test";
const code = () => randomBytes(32).toString("base64url");
const word = (text, mark = "known", fields = {}) => ({
  book: "full", word: text, mark, at: 1796280000000, doneDate: null, ...fields
});
const operation = entry => ({ ...entry, opId: randomUUID() });

function environment(t, allowedOrigin = origin) {
  const instances = new Map();
  t.after(() => instances.forEach(({ database }) => database.close()));
  return {
    ALLOWED_ORIGIN: allowedOrigin,
    PROGRESS: {
      idFromName(name) {
        assert.match(name, /^[0-9a-f]{64}$/);
        return name;
      },
      get(name) {
        if (!instances.has(name)) {
          const database = new DatabaseSync(":memory:");
          const storage = {
            sql: {
              exec(query, ...values) {
                const statement = database.prepare(query);
                if (!/^SELECT/.test(query)) return { rowsWritten: statement.run(...values).changes };
                return {
                  one: () => statement.get(...values),
                  toArray: () => statement.all(...values)
                };
              }
            },
            transactionSync(callback) {
              database.exec("BEGIN");
              try {
                const result = callback();
                database.exec("COMMIT");
                return result;
              } catch (error) {
                database.exec("ROLLBACK");
                throw error;
              }
            }
          };
          instances.set(name, { database, progress: new Progress({ storage }) });
        }
        return {
          fetch(url, options) {
            assert.equal(new Headers(options.headers).has("Authorization"), false);
            return instances.get(name).progress.fetch(new Request(url, options));
          }
        };
      }
    }
  };
}

function sync(env, key, fields = {}, headers = {}) {
  return worker.fetch(new Request(service + "/v1/sync", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json", Origin: origin, ...headers },
    body: JSON.stringify({ since: 0, seed: [], changes: [], ...fields })
  }), env);
}

test("routes, CORS, authentication and bounded validation", async t => {
  const env = environment(t);
  const health = await worker.fetch(new Request(service + "/health"), env);
  assert.deepEqual(await health.json(), { ok: true });
  const preflight = await worker.fetch(new Request(service + "/v1/sync", {
    method: "OPTIONS", headers: { Origin: origin }
  }), env);
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), origin);
  assert.match(preflight.headers.get("Access-Control-Allow-Headers"), /Authorization/);
  assert.equal((await sync(env, code(), {}, { Origin: "https://elsewhere.test" })).status, 403);
  assert.equal((await sync(env, "short")).status, 401);
  assert.equal((await sync(env, code(), { since: -1 })).status, 400);
  assert.equal((await sync(env, code(), { seed: [word("invalid/word")] })).status, 400);
  assert.equal((await sync(env, code(), { seed: [word("according to")] })).status, 200);
  assert.equal((await sync(env, code(), { seed: [word("hello", "known", { book: "unknown" })] })).status, 400);
  assert.equal((await sync(env, code(), { seed: [word("state", "known", { doneDate: "2026-11-31" })] })).status, 400);
  assert.equal((await sync(env, code(), { excess: "x".repeat(2 * 1024 * 1024) })).status, 413);
  const devOrigin = "http://localhost:4173";
  const devMode = await sync(environment(t, devOrigin), code(), {}, { Origin: devOrigin });
  assert.equal(devMode.headers.get("Access-Control-Allow-Origin"), devOrigin);
  assert.match(devMode.headers.get("Cache-Control"), /no-store/);
});

test("seed, concurrent writes, clears, retries and code isolation", async t => {
  const env = environment(t);
  const key = code();
  const learned = word("reduce", "known", { doneDate: "2026-12-03" });
  const review = word("state", "review", { review: { addedAt: 12, lastReviewedAt: 15, attempts: 2 } });
  const seeded = await sync(env, key, { seed: [learned, review] });
  assert.equal(seeded.status, 200);
  assert.deepEqual(await seeded.json(), { revision: 2, entries: [learned, review] });

  const clear = operation(word("reduce", "clear"));
  const secondBook = word("reduce", "known", { book: "common" });
  const [cleared, changed] = await Promise.all([
    sync(env, key, { since: 2, changes: [clear] }),
    sync(env, key, { since: 2, changes: [operation(secondBook)] })
  ]);
  assert.equal(cleared.status, 200);
  assert.equal(changed.status, 200);
  const replay = await sync(env, key, { since: 2, seed: [learned], changes: [clear] });
  assert.equal(replay.status, 200);
  const { revision, entries } = await replay.json();
  assert.equal(revision, 4);
  assert.equal(entries.length, 2);
  assert.deepEqual(entries.find(entry => entry.book === "full"), word("reduce", "clear", { doneDate: "2026-12-03" }));
  assert.deepEqual(entries.find(entry => entry.book === "common"), secondBook);
  assert.deepEqual(await (await sync(env, key, { since: revision })).json(), { revision: 4, entries: [] });
  assert.deepEqual(await (await sync(env, code())).json(), { revision: 0, entries: [] });
});

test("merges PDF progress from devices without overwriting cloud marks", async t => {
  const env = environment(t);
  const key = code();
  const saved = word("reduce", "review", { book: "pdf", review: { addedAt: 12, lastReviewedAt: 15, attempts: 1 } });
  await sync(env, key, { seed: [saved] });

  const local = word("reduce", "known", { book: "pdf" });
  const newWord = word("opportunity", "known", { book: "pdf" });
  const secondDevice = await sync(env, key, { seed: [local, newWord] });
  assert.deepEqual(await secondDevice.json(), { revision: 2, entries: [saved, newWord] });

  const clear = word("reduce", "clear", { book: "pdf" });
  await sync(env, key, { since: 2, changes: [operation(clear)] });
  const laterDevice = await sync(env, key, { seed: [local], since: 2 });
  assert.deepEqual(await laterDevice.json(), { revision: 3, entries: [clear] });
});

test("supports all five books and rolls back oversized profile changes", async t => {
  const env = environment(t);
  const key = code();
  const seed = Array.from({ length: 20000 }, (_, index) => word("word" + index, "known", {
    book: index < 3849 ? "full" : index < 5216 ? "common" : index < 6583 ? "pdf"
      : index < 11823 ? "graduate" : "lianlian"
  }));
  let saved;
  for (let offset = 0; offset < seed.length; offset += 5000) {
    const response = await sync(env, key, { seed: seed.slice(offset, offset + 5000) });
    assert.equal(response.status, 200);
    saved = await response.json();
  }
  assert.equal(saved.revision, 20000);
  assert.equal(saved.entries.length, 20000);

  const change = operation(word("word0", "clear"));
  const rejected = await sync(env, key, {
    since: saved.revision,
    seed: [word("overflow", "known", { book: "graduate" })],
    changes: [change, operation(word("extra"))]
  });
  assert.equal(rejected.status, 400);
  assert.deepEqual(await (await sync(env, key, { since: saved.revision })).json(), {
    revision: 20000, entries: []
  });
  assert.deepEqual(await (await sync(env, key, { since: saved.revision, changes: [change] })).json(), {
    revision: 20001, entries: [word("word0", "clear")]
  });
});
