// Service worker: menyimpan tampilan aplikasi supaya cepat dibuka.
// Data (Supabase) selalu diambil langsung dari internet.
const CACHE = "bank-sampah-v24";
const FILE = ["./", "styles.css", "app.js", "data.js", "huruf.js", "laporan.js", "config.js",
  "manifest.webmanifest", "icons/logo-sekolah.png", "icons/favicon-64.png", "icons/icon-192.png",
  "vendor/qrcode.js", "vendor/jsQR.js", "vendor/supabase.js"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Ambil versi terbaru dari internet dulu; kalau offline, pakai simpanan.
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then((res) => {
      // Simpan hanya jawaban utuh (bukan hasil pengalihan/galat) untuk dipakai saat offline.
      if (res.ok && !res.redirected) { const salinan = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, salinan)); }
      return res;
    }).catch(() => caches.match(e.request).then((r) => r || caches.match("./")))
  );
});
