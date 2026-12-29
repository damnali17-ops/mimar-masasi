// Mimar Masası • Yalnızca eksiksiz, derlemeyle aynı dosyaları kullan.
const files = {
  "icon-180.png": "768de8d9d74e63ca8302b6451cae06ec668ecf8307d7d1776d7b89a1afc71b29",
  "icon-192.png": "14add74447820eac207a1529be8490fb66448b3834b9dbfeced28b86fe4d205b",
  "icon-512.png": "c6fca7807927e3ddf248c37925a0ecccfec67f5c6ad525ceca85204676b08dbc",
  "index.html": "e8c178fadb0cd8fc205d5a38a815529f1f1e7377db6eff1b35d11d6aeaca80e7",
  "manifest.webmanifest": "425c84f7e09cdef4d53761d6d0f26feafabcfcc3b4641e9e0612f2e6499d6761"
};
const root = self.registration.scope;
const prefix = "masa-pwa:" + root + ":";
const shell = prefix + "v4-002974afefc84abbe9befbc2564a7a6d6c63d419347cc798ecc00e758d632839";
const paths = new Map(Object.keys(files).map(name => [new URL(name, root).pathname, name]));
paths.set(new URL(root).pathname, "index.html");

async function download(name) {
  const url = new URL(name, root).href;
  const response = await fetch(url, {cache: "no-store", redirect: "error"});
  if (response.status !== 200 || response.redirected) throw Error(name + " HTTP " + response.status);
  const type = response.headers.get("content-type") || "";
  if (name === "index.html" && type.split(";")[0].trim().toLowerCase() !== "text/html")
    throw Error("HTML türü geçersiz");
  const bytes = await response.clone().arrayBuffer();
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  const hex = Array.from(new Uint8Array(hash), x => x.toString(16).padStart(2,"0")).join("");
  if (hex !== files[name]) throw Error("Eksik veya farklı dosya " + name);
  return response;
}

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    // Önce tüm gövdeleri doğrula. Kısmi yazım etkin sürümü etkilemez.
    const items = await Promise.all(Object.keys(files).map(async name => [name, await download(name)]));
    const cache = await caches.open(shell);
    for (const [name, response] of items) await cache.put(new URL(name, root).href, response);
    // Açık oturumlar kapanana kadar bekle.
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    for (const key of keys) {
      if (key.startsWith(prefix) && key !== shell && /^v[0-9]+-[a-f0-9]{64}$/.test(key.slice(prefix.length)))
        await caches.delete(key).catch(() => false);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || req.headers.has("range")) return;
  const name = paths.get(url.pathname);
  if (!name) return;
  event.respondWith((async () => {
    const key = new URL(name, root).href;
    try {
      const hit = await caches.match(key, {cacheName: shell, ignoreVary: true});
      if (hit && hit.status === 200) return hit;
    } catch {}
    // Tarayıcı depoyu boşalttıysa yalnız aynı derlemenin dosyasını geri al.
    try {
      const res = await download(name);
      try { await (await caches.open(shell)).put(key, res.clone()); } catch {}
      return res;
    } catch {
      return new Response("Mimar Masası dosyası bulunamadı. Bağlantıyı kontrol edin.", {
        status: 503, headers: {"Content-Type":"text/plain;charset=utf-8","Cache-Control":"no-store"}
      });
    }
  })());
});
