# Panduan frontend: notifikasi pengingat tugas (PWA dan web push)

Untuk Aqil (dan asisten AI yang membantu Aqil). Bagian backend dan worker sudah selesai dan diuji; dokumen ini menjelaskan apa yang tinggal dikerjakan di frontend supaya notifikasi benar-benar masuk ke HP. Kontrak endpoint ada di `docs/api.md` bagian "Langganan notifikasi (F10)". Alasan desainnya di `docs/keputusan.md` (10 Desember 2026).

Setelah `git pull`, jalankan `npm ci`. Tidak ada migrasi baru.

## Ringkasan alur

```
[tombol "Aktifkan notifikasi"]                         (frontend, Aqil)
   1. GET  /api/v1/push-subscriptions/public-key      -> kunci publik VAPID
   2. navigator.serviceWorker.register("/sw.js")
   3. Notification.requestPermission()
   4. pushManager.subscribe({ userVisibleOnly, applicationServerKey })
   5. POST /api/v1/push-subscriptions                 -> disimpan di push_subscriptions

[worker, tiap menit]                                    (backend, Zaki, sudah jadi)
   pengingat jatuh tempo -> anggota kelas yang progres tugasnya belum "done"
   -> kirim web push ke semua perangkat mereka

[public/sw.js di HP]                                    (frontend, Aqil)
   event "push"              -> showNotification(title, { body, tag, data: { url } })
   event "notificationclick" -> buka url
```

## Yang dikerjakan frontend

| No  | Berkas                                       | Isi                                                                |
| --- | -------------------------------------------- | ------------------------------------------------------------------ |
| 1   | `src/app/manifest.ts`                        | Manifest PWA (nama, ikon, `display: "standalone"`)                 |
| 2   | `public/icons/`                              | Ikon 192x192 dan 512x512 PNG (boleh juga versi `maskable`)         |
| 3   | `public/sw.js`                               | Service worker: menampilkan notifikasi dan membuka halaman         |
| 4   | `src/lib/push.ts`                            | Fungsi aktifkan dan matikan notifikasi (contoh di bawah)           |
| 5   | Komponen tombol, misalnya di Profil dan Meja | Tombol "Aktifkan notifikasi" dan petunjuk "Add to Home Screen" iOS |

Panduan resmi Next.js versi kita ada di `node_modules/next/dist/docs/01-app/02-guides/progressive-web-apps.md`. Ikuti bagian manifest dan service worker-nya, tetapi **abaikan bagian Server Action `sendNotification`** karena pengiriman sudah ditangani worker.

### 1. Manifest

```ts
// src/app/manifest.ts
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Klass",
    short_name: "Klass",
    description: "Kelas, materi, jadwal, dan tugas dalam satu tempat.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#ffffff", // sesuaikan dengan token design system
    theme_color: "#ffffff",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
```

### 2. Service worker

Isi notifikasi dari server selalu berbentuk JSON berikut (tipe `PushMessage` di `src/server/push/index.ts`):

```json
{
  "title": "Pengingat tugas: Laporan praktikum",
  "body": "Basis Data · tenggat Jumat, 11 Des 21.00 WIB",
  "url": "/classes/<classId>/progress",
  "tag": "tugas-<assignmentId>"
}
```

```js
// public/sw.js
// Sengaja tanpa cache offline: service worker ini hanya untuk notifikasi,
// supaya tidak ada halaman lama yang tersangkut di HP pengguna.
self.addEventListener("push", (event) => {
  if (!event.data) return;
  const pesan = event.data.json();
  event.waitUntil(
    self.registration.showNotification(pesan.title, {
      body: pesan.body,
      tag: pesan.tag, // pengingat H-3 dan H-1 tugas yang sama saling menggantikan
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url: pesan.url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const tujuan = new URL(event.notification.data?.url ?? "/dashboard", self.location.origin).href;
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((jendela) => {
      const ada = jendela.find((j) => j.url === tujuan);
      return ada ? ada.focus() : clients.openWindow(tujuan);
    }),
  );
});
```

Tambahkan header untuk `sw.js` di `next.config.ts` supaya browser selalu mengambil versi terbaru (contohnya ada di panduan Next.js di atas, bagian "Security Headers": `Cache-Control: no-cache, no-store, must-revalidate` dan `Content-Type: application/javascript`). Itu satu-satunya perubahan config; kabari Zaki di PR karena `next.config.ts` milik Zaki.

### 3. Fungsi aktifkan dan matikan

```ts
// src/lib/push.ts
import { api } from "@/lib/api-client";
import type { PushPublicKeyDto, PushSubscriptionDto } from "@/types/api/push-subscription";

/** Browser ini bisa menerima push? (false di Safari iPhone yang belum di-"Add to Home Screen") */
export function pushDidukung() {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

function keUint8Array(base64Url: string) {
  const base64 = (base64Url + "=".repeat((4 - (base64Url.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  return Uint8Array.from(atob(base64), (huruf) => huruf.charCodeAt(0));
}

/** Panggil HANYA dari klik tombol (iOS menolak izin yang diminta tanpa klik). */
export async function aktifkanNotifikasi(): Promise<"aktif" | "ditolak" | "tidak-didukung"> {
  if (!pushDidukung()) return "tidak-didukung";

  const { data } = await api<PushPublicKeyDto>("/push-subscriptions/public-key");
  if (!data.publicKey) return "tidak-didukung"; // server belum mengatur kunci VAPID

  const registrasi = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  if ((await Notification.requestPermission()) !== "granted") return "ditolak";

  const langganan =
    (await registrasi.pushManager.getSubscription()) ??
    (await registrasi.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keUint8Array(data.publicKey),
    }));

  const json = langganan.toJSON();
  await api<PushSubscriptionDto>("/push-subscriptions", {
    method: "POST",
    body: JSON.stringify({
      endpoint: json.endpoint,
      p256dh: json.keys?.p256dh,
      auth: json.keys?.auth,
    }),
  });
  return "aktif";
}

export async function matikanNotifikasi() {
  const registrasi = await navigator.serviceWorker.getRegistration();
  const langganan = await registrasi?.pushManager.getSubscription();
  if (!langganan) return;
  await api<null>("/push-subscriptions", {
    method: "DELETE",
    body: JSON.stringify({ endpoint: langganan.endpoint }),
  });
  await langganan.unsubscribe();
}
```

Catatan:

1. `POST /push-subscriptions` aman dipanggil berulang. Endpoint yang sama dijawab 200, yang baru 201. Jadi boleh dipanggil lagi setiap pengguna membuka Profil untuk menyegarkan langganan.
2. Panggil `matikanNotifikasi()` juga sebelum keluar (logout), supaya HP bersama tidak menerima pengingat akun lain.
3. `409 CONFLICT` berarti endpoint perangkat ini masih terdaftar atas nama akun lain. Minta pengguna mematikan notifikasi di akun lama, atau panggil `langganan.unsubscribe()` lalu aktifkan ulang supaya browser membuat endpoint baru.

### 4. Tampilan tombol

| Keadaan                                                      | Tampilkan                                                                                    |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| `pushDidukung()` false dan perangkat iPhone/iPad             | Petunjuk: ketuk tombol Bagikan, lalu "Add to Home Screen", buka Klass dari ikon itu          |
| `publicKey` null                                             | Sembunyikan tombol (server belum siap)                                                       |
| `Notification.permission === "denied"`                       | "Notifikasi diblokir. Izinkan lewat pengaturan situs di browser." Tombol tidak bisa membantu |
| Sudah berlangganan (`pushManager.getSubscription()` ada isi) | "Notifikasi aktif" dan tombol "Matikan"                                                      |
| Selain itu                                                   | Tombol "Aktifkan notifikasi"                                                                 |

Deteksi sudah terpasang sebagai aplikasi: `window.matchMedia("(display-mode: standalone)").matches`.

## Siapa yang menerima pengingat

1. Pengingat dibuat PJ atau admin lewat `reminderTimes` saat membuat atau mengubah tugas (sudah ada di dialog tugas buatan Aqil).
2. Saat waktunya tiba, worker mengirim ke semua anggota kelas **yang status progres tugas itu belum `done`** di Papan saya. Yang sudah menandai selesai tidak diganggu.
3. Satu orang bisa punya beberapa perangkat; semuanya menerima.
4. Pengingat untuk tugas yang tenggatnya sudah lewat tidak dikirim.
5. Klik notifikasi membuka `/classes/{classId}/progress`.

## Cara mencoba di laptop

1. Minta Zaki atau buat sendiri kunci VAPID: `npx web-push generate-vapid-keys`, lalu isi `VAPID_PUBLIC_KEY` dan `VAPID_PRIVATE_KEY` di `.env` (lihat `.env.example`). Kunci laptop boleh berbeda dari server.
2. Terminal 1: `npm run dev`. Terminal 2: `npm run worker`.
3. Buka `http://localhost:3000` di Chrome (localhost dianggap aman, jadi push jalan tanpa HTTPS), masuk lewat `/dev/login`, aktifkan notifikasi.
4. Buat tugas dengan pengingat beberapa menit dari sekarang. Dalam satu menit setelah waktunya, terminal worker mencatat "1 pengingat: 1 terkirim" dan notifikasi muncul.
5. Di DevTools, tab Application, bagian Service Workers, tombol "Push" bisa mengirim pesan uji langsung ke `sw.js`, misalnya `{"title":"Uji","body":"Halo","url":"/dashboard","tag":"uji"}`.

Uji di HP butuh HTTPS, jadi baru bisa di `beta.klass.my.id`. iPhone wajib iOS 16.4 ke atas dan Klass harus dibuka dari ikon Home Screen.

## Checklist

- [ ] `src/app/manifest.ts` dan ikon 192 dan 512
- [ ] `public/sw.js` tanpa cache offline, membaca `title`, `body`, `url`, `tag`
- [ ] Header `Cache-Control` untuk `/sw.js` (kabari Zaki, `next.config.ts`)
- [ ] `src/lib/push.ts`: aktifkan, matikan, cek dukungan
- [ ] Tombol notifikasi dengan lima keadaan di tabel atas, dipanggil dari klik
- [ ] Petunjuk "Add to Home Screen" untuk iPhone
- [ ] Matikan langganan saat logout
- [ ] Dicoba di laptop dengan `npm run worker`
