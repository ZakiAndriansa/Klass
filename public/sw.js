// Service worker Klass. Pemilik: Aqil.
//
// Sengaja tanpa cache offline: service worker ini hanya untuk notifikasi pengingat tugas dan jadwal,
// supaya tidak ada halaman lama yang tersangkut di HP pengguna.
//
// Isi pesan dari server (tipe `PushMessage` di `src/server/push/index.ts`):
//   { "title": "...", "body": "...", "url": "/classes/<id>/progress", "tag": "tugas-<id>" }

self.addEventListener("install", () => {
  // Versi baru langsung dipakai tanpa menunggu semua tab ditutup.
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let pesan = {};
  try {
    pesan = event.data ? event.data.json() : {};
  } catch {
    pesan = { body: event.data ? event.data.text() : "" };
  }

  // Safari mencabut langganan bila push diterima tanpa notifikasi yang ditampilkan,
  // jadi notifikasi SELALU ditampilkan walaupun isinya tidak lengkap.
  event.waitUntil(
    self.registration.showNotification(pesan.title || "Klass", {
      body: pesan.body || "Ada pengingat baru di Klass.",
      tag: pesan.tag, // pengingat tugas atau jadwal yang sama saling menggantikan
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url: pesan.url || "/dashboard" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const tujuan = new URL(event.notification.data?.url ?? "/dashboard", self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((jendela) => {
      const sama = jendela.find((j) => j.url === tujuan);
      if (sama) return sama.focus();

      // Aplikasi sudah terbuka di halaman lain: pakai jendela itu, jangan membuka yang baru.
      const lain = jendela.find((j) => new URL(j.url).origin === self.location.origin);
      if (lain && "navigate" in lain) {
        return lain.navigate(tujuan).then((j) => (j ? j.focus() : undefined));
      }
      return self.clients.openWindow(tujuan);
    }),
  );
});
