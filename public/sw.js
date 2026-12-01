const CACHE_NAME = "pix-paes-v2";
const PRECACHE_ASSETS = [
  "/manifest.json",
  "/por.traineddata.gz",
  "/icons/favicon-zoom.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

const DB_NAME = "pix-paes-share";
const STORE_NAME = "shared";
const RECORD_KEY = "latest";

function openShareDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function saveSharedPayload(payload) {
  const db = await openShareDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.put(payload, RECORD_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // Intercept Web Share Target POST requests (suporta 1 ou múltiplos arquivos)
  if (url.pathname === "/share-target" && event.request.method === "POST") {
    event.respondWith(
      (async () => {
        try {
          const formData = await event.request.formData();
          const title = formData.get("title")?.toString() || "";
          const text = formData.get("text")?.toString() || "";
          const sharedUrl = formData.get("url")?.toString() || "";
          const rawFiles = formData
            .getAll("file")
            .filter((f) => f && typeof f !== "string" && f.size > 0);

          const files = await Promise.all(
            rawFiles.map(async (f) => ({
              name: f.name || "comprovante",
              type: f.type || "application/octet-stream",
              size: f.size,
              buffer: await f.arrayBuffer(),
            }))
          );

          await saveSharedPayload({
            title,
            text,
            url: sharedUrl,
            file: files[0] || null,
            files,
            receivedAt: Date.now(),
          });

          return Response.redirect("/leitor?shared=1", 303);
        } catch (err) {
          console.error("[SW] Error handling share-target:", err);
          return Response.redirect("/leitor?shared_error=1", 303);
        }
      })()
    );
    return;
  }

  if (event.request.method !== "GET") return;
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  // Cache-first for OCR traineddata and static icons
  if (
    url.pathname === "/por.traineddata.gz" ||
    url.pathname.startsWith("/icons/")
  ) {
    event.respondWith(
      caches.match(event.request).then(
        (cached) =>
          cached ||
          fetch(event.request).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
            }
            return res;
          })
      )
    );
    return;
  }

  // Network-first with cache fallback for app routes and assets
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res.ok && event.request.mode === "navigate") {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
