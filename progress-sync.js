(() => {
  const connectionKey = "cet4-progress-sync-v1";
  const codePattern = /^[A-Za-z0-9_-]{43}$/;
  const interval = 12_000;
  const batchSize = 128;

  window.createProgressSync = ({ endpoint, snapshot, apply, onStatus, bookIds = () => [] }) => {
    let syncUrl;
    try {
      syncUrl = new URL("/v1/sync", endpoint);
      if (syncUrl.protocol !== "https:" && !(syncUrl.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(syncUrl.hostname))) syncUrl = null;
    } catch {
      syncUrl = null;
    }

    let session = null;
    let timer;
    let lastOrder = 0;

    function readConnection() {
      const value = JSON.parse(localStorage.getItem(connectionKey));
      return value && codePattern.test(value.code) ? value : null;
    }

    function outboxPrefix(code) {
      return connectionKey + ":outbox:" + code + ":";
    }

    function pendingEntries(code) {
      const prefix = outboxPrefix(code);
      const items = [];
      for (let index = 0; index < localStorage.length; index += 1) {
        const key = localStorage.key(index);
        if (!key?.startsWith(prefix)) continue;
        const item = JSON.parse(localStorage.getItem(key));
        if (item) items.push(item);
      }
      return items.sort((left, right) => left.order - right.order ||
        left.change.opId.localeCompare(right.change.opId));
    }

    function seededBookIds(settings) {
      if (Array.isArray(settings.seededBooks)) return new Set(settings.seededBooks);
      const seeded = new Set(settings.seeded ? ["full", "common"] : []);
      if (settings.pdfSeeded) seeded.add("pdf");
      return seeded;
    }

    function schedule(delay = interval) {
      clearTimeout(timer);
      if (session && !document.hidden) timer = setTimeout(refresh, delay);
    }

    function adoptConnection(settings) {
      if (session?.code === settings?.code) return;
      session?.controller?.abort();
      session = settings && { code: settings.code, revision: 0 };
      schedule(0);
      if (!session) onStatus("idle");
    }

    async function syncOnce(active) {
      if (session !== active) return false;

      const settings = readConnection();
      if (settings?.code !== active.code) {
        adoptConnection(settings);
        return false;
      }
      const batch = pendingEntries(active.code).slice(0, batchSize);
      const seeded = seededBookIds(settings);
      const bookToSeed = bookIds().find(book => !seeded.has(book));
      const since = bookToSeed ? 0 : active.revision;
      if (!active.loaded || bookToSeed || batch.length) onStatus("syncing");
      const controller = new AbortController();
      active.controller = controller;
      const timeout = setTimeout(() => controller.abort(), 15_000);
      try {
        const response = await fetch(syncUrl, {
          method: "POST",
          headers: {
            Authorization: "Bearer " + active.code,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            since,
            seed: bookToSeed ? snapshot(bookToSeed) : [],
            changes: batch.map(item => item.change)
          }),
          cache: "no-store",
          credentials: "omit",
          redirect: "error",
          signal: controller.signal
        });
        if (!response.ok) throw new Error("Sync rejected");
        const { revision, entries } = await response.json();
        if (!Number.isSafeInteger(revision) || revision < since || !Array.isArray(entries)) {
          throw new Error("Invalid sync response");
        }
        if (session !== active || readConnection()?.code !== active.code) return false;

        const sent = new Set(batch.map(item => item.change.opId));
        const remaining = pendingEntries(active.code).filter(item => !sent.has(item.change.opId));
        // Entries waiting for their turn still represent the latest local edits.
        const updates = [...entries, ...remaining.map(item => item.change)];
        if (updates.length) apply(updates);
        const prefix = outboxPrefix(active.code);
        for (const { change } of batch) localStorage.removeItem(prefix + change.opId);
        if (bookToSeed) seeded.add(bookToSeed);
        const remainingBooks = bookIds().filter(book => !seeded.has(book));
        if (bookToSeed || !Array.isArray(settings.seededBooks)) {
          localStorage.setItem(connectionKey, JSON.stringify({
            code: active.code,
            seeded: remainingBooks.length === 0,
            seededBooks: [...seeded],
            pdfSeeded: seeded.has("pdf")
          }));
        }
        active.revision = revision;
        active.loaded = true;
        const more = remaining.length > 0 || remainingBooks.length > 0;
        onStatus(more ? "syncing" : "synced");
        return more;
      } finally {
        clearTimeout(timeout);
        active.controller = null;
      }
    }

    function refresh() {
      const active = session;
      if (!active || active.running) return active?.running;
      clearTimeout(timer);
      if (navigator.onLine === false) {
        onStatus("offline");
        return;
      }
      active.running = Promise.resolve().then(async () => {
        let more = false;
        try {
          // Other tabs on this browser share the same outbox and local study state.
          more = navigator.locks
            ? await navigator.locks.request(connectionKey, () => syncOnce(active))
            : await syncOnce(active);
        } catch {
          if (session === active) onStatus(navigator.onLine === false ? "offline" : "error");
        } finally {
          active.running = null;
          if (session === active) {
            if (more) refresh();
            else schedule();
          }
        }
      });
      return active.running;
    }

    function createCode() {
      const bytes = crypto.getRandomValues(new Uint8Array(32));
      return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    }

    function connect(value) {
      const code = String(value).trim();
      if (!syncUrl || !codePattern.test(code)) return false;
      try {
        const previous = readConnection();
        const settings = previous?.code === code ? previous : { code, seeded: false };
        localStorage.setItem(connectionKey, JSON.stringify(settings));
        adoptConnection(settings);
        refresh();
        return true;
      } catch {
        onStatus("error");
        return false;
      }
    }

    function disconnect() {
      try {
        localStorage.removeItem(connectionKey);
        adoptConnection(null);
        return true;
      } catch {
        onStatus("error");
        return false;
      }
    }

    function queue(entries) {
      if (!session || !entries.length) return;
      try {
        const prefix = outboxPrefix(session.code);
        for (const entry of entries) {
          const opId = crypto.randomUUID();
          lastOrder = Math.max(lastOrder + 1, Date.now());
          localStorage.setItem(prefix + opId, JSON.stringify({
            order: lastOrder,
            change: { ...entry, opId }
          }));
        }
        refresh();
      } catch {
        onStatus("error");
      }
    }

    if (syncUrl) {
      setTimeout(() => {
        try {
          adoptConnection(readConnection());
        } catch {
          onStatus("error");
        }
      }, 0);
      window.addEventListener("storage", event => {
        if (event.key !== connectionKey && event.key !== null) return;
        try {
          adoptConnection(readConnection());
        } catch {
          onStatus("error");
        }
      });
      window.addEventListener("online", refresh);
      window.addEventListener("focus", () => { if (!document.hidden) refresh(); });
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) clearTimeout(timer);
        else refresh();
      });
    }

    return {
      enabled: Boolean(syncUrl),
      get code() { return session?.code ?? ""; },
      createCode,
      connect,
      disconnect,
      queue,
      refresh
    };
  };
})();
