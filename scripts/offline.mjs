import { readdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
const root = path.resolve("dist");
async function walk(dir) {
  const list = [];
  for (const f of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) list.push(...(await walk(p)));
    else if (f.name !== "sw.js") list.push(p);
  }
  return list;
}
const paths = (await walk(root)).sort(),
  hash = createHash("sha256");
for (const file of paths) {
  hash.update(path.relative(root, file));
  hash.update(await readFile(file));
}
const files = paths.map(
  (f) => "./" + path.relative(root, f).split(path.sep).join("/"),
);
const startup = files.filter(
  (file) =>
    !file.startsWith("./biblia/") ||
    (/\/(libros|43)\.json$/.test(file) &&
      !file.includes("/bes/") &&
      !file.includes("/vbl/")),
);
await writeFile(
  path.join(root, "sw.js"),
  [
    'const name="sonorama.local."+new URL(self.registration.scope).pathname+"."+ ' +
      JSON.stringify(hash.digest("hex").slice(0, 16)) +
      ";",
    "const files=" + JSON.stringify(files) + ";",
    "const startup=" + JSON.stringify(startup) + ";",
    "const offlineAssets = new Set(files.map(file => new URL(file, self.registration.scope).href));",
    String.raw`const livePreview = location.hostname === '127.0.0.1' || location.hostname === 'localhost' || /^ais-dev-[a-z0-9-]+\.[a-z0-9-]+\.run\.app$/.test(location.hostname);`,
    "self.addEventListener('install',event=>event.waitUntil(caches.open(name).then(c=>c.addAll(startup)).then(()=>{if(livePreview)return self.skipWaiting()})));",
    "self.addEventListener('activate',event=>event.waitUntil((async()=>{const prefix='sonorama.local.'+new URL(self.registration.scope).pathname+'.'; for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==name)await caches.delete(k);await self.clients.claim()})()));",
    `self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  event.respondWith((async () => {
    const navigation = request.mode === 'navigate';
    if (livePreview && navigation) {
      try {
        return await fetch(request, { cache: 'no-store' });
      } catch {
        // Keep the installed shell available when the preview server is offline.
      }
    }
    const cache = await caches.open(name);
    const hit = await cache.match(navigation ? './index.html' : request, { ignoreSearch: true, ignoreVary: true });
    if (hit) return hit;
    const response = await fetch(request);
    if (response.ok && offlineAssets.has(url.href)) await cache.put(request, response.clone()).catch(() => {});
    return response;
  })());
});`,
    `let preparation;
self.addEventListener('message', event => {
  if (event.data?.kind !== 'check' || !event.ports[0]) return;
  preparation ??= (async () => {
    const cache = await caches.open(name);
    const missing = (await Promise.all(files.map(async file => await cache.match(file) ? null : file))).filter(Boolean);
    for (let start = 0; start < missing.length; start += 8) await cache.addAll(missing.slice(start, start + 8));
    return true;
  })().catch(() => false).finally(() => { preparation = undefined; });
  event.waitUntil(preparation.then(success => event.ports[0].postMessage(success)));
});`,
  ].join("\n"),
);
console.log("Archivos precargados:", startup.length, "de", files.length);
