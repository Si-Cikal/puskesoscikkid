/* E PUSKESOS service worker: cache kerangka aplikasi (offline) dan pengingat jadwal BPJS di latar belakang.
   Data Firestore tidak pernah disimpan di sini. Naikkan VERSI setiap kali index.html diperbarui. */
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js','https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');
firebase.initializeApp({apiKey:"AIzaSyA6uZArSJxClXU3RJ59NTpluVavaH1iMEA",authDomain:"e-puskesos-cikkid-efd76.firebaseapp.com",projectId:"e-puskesos-cikkid-efd76",storageBucket:"e-puskesos-cikkid-efd76.firebasestorage.app",messagingSenderId:"85021905891",appId:"1:85021905891:web:803e63bf5c3734ff5a46d6"});
const messaging = firebase.messaging();
// Pesan berisi data saja (tanpa field notification), sehingga notifikasi hanya tampil sekali.
messaging.onBackgroundMessage(p => {
  const d = p.data || {};
  self.registration.showNotification(d.title || 'E PUSKESOS', { body: d.body || '', icon: 'icon-192.png', badge: 'icon-192.png', tag: 'pengingat-bpjs', renotify: true, requireInteraction: true, silent: false, vibrate: [300, 150, 300, 150, 500], data: { url: d.link || './#antrian' } });
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) { if ('focus' in c) return c.focus(); }
    return clients.openWindow(url);
  }));
});

const VERSI = 'puskesos-v39';
const INTI = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
const LUAR = ['cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSI).then(c => c.addAll(INTI)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== VERSI).map(x => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(res => { const cp = res.clone(); caches.open(VERSI).then(c => c.put('index.html', cp)); return res; })
      .catch(() => caches.match('index.html')));
    return;
  }
  if (u.origin === location.origin || LUAR.includes(u.hostname)) {
    e.respondWith(caches.match(r).then(hit => {
      const net = fetch(r).then(res => { if (res && (res.ok || res.type === 'opaque')) { const cp = res.clone(); caches.open(VERSI).then(c => c.put(r, cp)); } return res; }).catch(() => hit);
      return hit || net;
    }));
  }
});
