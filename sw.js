// =========================================================================
// TRẠM VĂN — SERVICE WORKER QUẢN LÝ CACHE TỰ ĐỘNG CẬP NHẬT (v25.1)
// Mẹo nâng cấp: Mỗi lần cập nhật bản mới, chỉ cần tăng CACHE_VERSION
// (ví dụ: 'v12' -> 'v13') là mọi điện thoại/PC sẽ tự xóa cache cũ & tải bản mới.
// =========================================================================
const CACHE_VERSION = 'v37.3';
const CACHE_NAME = 'tram-van-8plus-' + CACHE_VERSION;

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './images/owl/scene_morning.jpg',
  './images/owl/scene_sunset.jpg',
  './images/owl/scene_rain.jpg',
  './images/owl/scene_night.jpg',
  './images/owl/owl_study.jpg',
  './images/owl/owl_celebrate.jpg',
  './images/owl/owl_sleepy.jpg',
  './images/owl/owl_encourage.jpg',
  './images/owl/diary_ch1.jpg',
  './images/owl/diary_ch2.jpg',
  './images/owl/diary_ch3.jpg',
  './images/owl/diary_ch4.jpg',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png',
  './icons/icon.svg'
];

const EXTERNAL_UI_HOSTS = [
  'cdn.tailwindcss.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com'
];

// Cài đặt & lưu bộ nhớ đệm cốt lõi (kèm thử pre-cache Tailwind CSS cho chế độ offline)
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(async (cache) => {
        await cache.addAll(CORE_ASSETS);
        try {
          const twReq = new Request('https://cdn.tailwindcss.com/3.4.17', { mode: 'no-cors' });
          const twRes = await fetch(twReq);
          if (twRes) await cache.put('https://cdn.tailwindcss.com/3.4.17', twRes);
        } catch (e) {
          // Bỏ qua nếu thiết bị cài đặt khi đang ngoại tuyến
        }
      })
      .then(() => self.skipWaiting())
  );
});

// Kích hoạt: Tự động dọn sạch toàn bộ cache phiên bản cũ
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('tram-van-8plus-') && key !== CACHE_NAME)
          .map((oldKey) => caches.delete(oldKey))
      )
    ).then(() => self.clients.claim())
  );
});

// Nhận lệnh cập nhật tức thì từ trang web
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Chiến lược tải thông minh:
// - Bỏ qua API AI (Gemini/Vertex) & Firebase Firestore để luôn dùng dữ liệu sống
// - Network-First cho trang HTML (luôn ưu tiên bản mới nhất khi có mạng, mất mạng dùng cache)
// - Stale-While-Revalidate cho tài nguyên nội bộ & CDN giao diện (Tailwind, Google Fonts)
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (req.headers.has('range') || new URL(req.url).pathname.endsWith('.mp3')) return;

  const url = new URL(req.url);
  if (
    url.hostname.includes('generativelanguage.googleapis.com') ||
    url.hostname.includes('aiplatform.googleapis.com') ||
    url.hostname.includes('workers.dev') ||
    url.hostname.includes('firebase') ||
    url.hostname.includes('firestore') ||
    url.hostname.includes('identitytoolkit')
  ) {
    return;
  }

  const isHtml = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');
  if (isHtml) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
    );
    return;
  }

  const isExternalUi = EXTERNAL_UI_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith('.' + h));
  if (url.origin === self.location.origin || isExternalUi) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const networkFetch = fetch(req)
          .then((res) => {
            if (res && (res.status === 200 || res.type === 'opaque')) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
  }
});
