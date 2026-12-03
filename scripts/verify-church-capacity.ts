import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { mkdirSync, mkdtempSync } from "node:fs";
import { openChurchDatabase } from "../server/church/schema";
import { startChurchServer } from "../server/church/http";
import { newService, seed } from "../src/workstation/model";

const fixture = resolve("build/church-capacity");
mkdirSync(fixture, { recursive: true });
const db = openChurchDatabase(resolve(mkdtempSync(resolve(fixture, "run-")), "capacity.sqlite"));
const count = 100;
const church = crypto.randomUUID();
const sessions = Array.from({ length: count }, (_, index) => {
  const id = crypto.randomUUID(),
    token = randomBytes(32).toString("base64url");
  db.query(
    "INSERT INTO accounts (id,username,name,password,recovery) VALUES (?,?,?,?,?)",
  ).run(id, "p" + index, "Prueba " + index, "", "");
  db.query("INSERT INTO sessions VALUES (?,?,?)").run(
    createHash("sha256").update(token).digest("hex"),
    id,
    Date.now() + 120_000,
  );
  return { id, cookie: "sonorama_session=" + token };
});
const score = seed(true).songs[0];
const service = {
  ...newService("Ensayo de capacidad", "2030-01-06"),
  published: true,
  entries: [
    { id: crypto.randomUUID(), score, key: score.key, practiced: false },
  ],
};
db.query("INSERT INTO churches (id,name,desk) VALUES (?,?,?)").run(
  church,
  "Prueba de capacidad",
  JSON.stringify({ ...seed(false), songs: [score], services: [service] }),
);
for (const [i, session] of sessions.entries())
  db.query("INSERT INTO memberships VALUES (?,?,?)").run(
    church,
    session.id,
    i ? "musician" : "owner",
  );
const app = startChurchServer({
  db,
  root: resolve("dist"),
  hostname: "127.0.0.1",
  port: 0,
});
const origin = app.server.url.origin;
const base = origin + "/api/church/churches/" + church;
const transport = new AbortController();
const time: number[] = [];
try {
  const streams = await Promise.all(
    sessions.map(async (session) => {
      const result = await fetch(base + "/events", {
        headers: { Cookie: session.cookie },
        signal: transport.signal,
      });
      assert.equal(result.status, 200);
      const reader = result.body!.getReader();
      assert.match(
        new TextDecoder().decode((await reader.read()).value),
        /refresh|retry/,
      );
      return reader;
    }),
  );
  const listeners = streams.map(async (reader) => {
    let updates = 0;
    while (updates < 3) {
      const { value, done } = await reader.read();
      if (done) throw Error("Se cerró un stream antes de completar la prueba.");
      updates += (
        new TextDecoder().decode(value).match(/event: refresh/g) || []
      ).length;
    }
  });
  for (let i = 0; i < 4; i++) {
    const live = await fetch(base + "/live", {
      method: "PUT",
      headers: {
        Cookie: sessions[0].cookie,
        Origin: origin,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        serviceId: service.id,
        entryId: service.entries[0].id,
        fragment: 0,
      }),
      signal: AbortSignal.timeout(5000),
    });
    assert.equal(live.status, 200);
    await Promise.all(
      sessions.map(async (session) => {
        const start = performance.now();
        const snapshot = await fetch(base, {
          headers: { Cookie: session.cookie },
          signal: AbortSignal.timeout(5000),
        });
        assert.equal(snapshot.status, 200);
        assert.equal(
          (await snapshot.json()).live.entryId,
          service.entries[0].id,
        );
        time.push(performance.now() - start);
      }),
    );
    if (i === 0) await Bun.sleep(18_300);
  }
  let watchdog: ReturnType<typeof setTimeout>;
  try {
    await Promise.race([
      Promise.all(listeners),
      new Promise((_, reject) => {
        watchdog = setTimeout(
          () =>
            reject(Error("No llegaron todos los eventos de sincronización.")),
          5000,
        );
      }),
    ]);
  } finally {
    clearTimeout(watchdog!);
  }
  time.sort((a, b) => a - b);
  const results = {
    concurrentSessions: streams.length,
    snapshotRequests: time.length,
    snapshotP95Ms: Math.round(time[Math.ceil(time.length * 0.95) - 1]),
    streamedUpdatesPerClient: 3,
  };
  await Bun.write(
    "docs/church-capacity-results.json",
    JSON.stringify(results, null, 2),
  );
  console.log(results);
} finally {
  transport.abort();
  app.stop();
}
