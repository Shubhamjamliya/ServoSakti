// Firebase web config values are public client-side identifiers (not secrets). A service worker can't read
// Vite's import.meta.env, so they are inlined here — keep in sync with frontend/.env.
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyCCYOrD8kjVGZ3t8fMAuy-J3ZD1Jd026BE',
  authDomain: 'aftenza.firebaseapp.com',
  projectId: 'aftenza',
  storageBucket: 'aftenza.firebasestorage.app',
  messagingSenderId: '286603471052',
  appId: '1:286603471052:web:34df14e6ddcccbe08ffa69',
});

const messaging = firebase.messaging();

// FCM shows `notification` payloads itself when the page is in the background; this covers data-only messages.
messaging.onBackgroundMessage((payload) => {
  if (payload.notification) return;
  const { title, body } = payload.data || {};
  if (title) self.registration.showNotification(title, { body, icon: '/favicon.svg', data: { link: (payload.data || {}).link } });
});

// The backend puts the target screen in data.link (e.g. /engineer/jobs); fall back to the app root.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const link = data.link || data.FCM_MSG?.data?.link || '/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => 'focus' in c);
      if (open) { open.navigate?.(link); return open.focus(); }
      return clients.openWindow(link);
    })
  );
});
