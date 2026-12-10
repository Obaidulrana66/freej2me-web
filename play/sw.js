// Madboy Play offline helper (service worker)
// - App files (pages, scripts, EmulatorJS engine): network first, cached copy when offline.
// - Emulator cores (big .data files): cached on first use, then served from the phone.
const VERSION = 'mbplay-v5';
const CORES = 'mbplay-cores';            // kept across updates (cores only change with EmulatorJS versions)
const SHELL = [
    "./",
    "index.html",
    "player.html",
        "pad.js?v=5",
    "pad.css?v=5",
    "db.js?v=5",
    "offline.js?v=5",
    "icon-180.png",
    "ejs/data/src/GameManager.js",
    "ejs/data/src/compression.js",
    "ejs/data/src/emulator.js",
    "ejs/data/src/gamepad.js",
    "ejs/data/src/nipplejs.js",
    "ejs/data/src/shaders.js",
    "ejs/data/src/socket.io.min.js",
    "ejs/data/src/storage.js",
    "ejs/data/loader.js",
    "ejs/data/emulator.css",
    "ejs/data/compression/extractzip.js",
    "ejs/data/compression/extract7z.js",
    "ejs/data/compression/libunrar.js",
    "ejs/data/compression/libunrar.wasm"
];

self.addEventListener('install', e => {
    e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL).catch(err => console.warn('precache', err))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
    e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('mbplay') && k !== VERSION && k !== CORES).map(k => caches.delete(k))))
        .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
    const req = e.request;
    const url = new URL(req.url);
    if (req.method !== 'GET' || url.origin !== location.origin) return;     // box art, CDN: browser handles it
    if (/\/cores\/.+\.(data|json)$/.test(url.pathname)) {
        e.respondWith(caches.open(CORES).then(async c => {
            const hit = await c.match(req);
            if (hit) return hit;
            const res = await fetch(req);
            if (res.ok) c.put(req, res.clone());
            return res;
        }));
        return;
    }
    e.respondWith(fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
        return res;
    }).catch(() => caches.match(req, { ignoreSearch: url.pathname.endsWith('.html') || url.pathname.endsWith('/') })));
});
