import type { PushPublicKeyDto, PushSubscriptionDto } from "@/types/api/push-subscription";

import { api } from "./api-client";

/**
 * Langganan notifikasi pengingat tugas dan jadwal (web push, F10) dari browser. Pemilik: Aqil.
 *
 * Hanya dipakai di Client Component. Alur lengkapnya di `docs/panduan-frontend-notifikasi.md`.
 * Semua panggilan API memakai `alihkanSaat401: false`, supaya kegagalan notifikasi tidak
 * memindahkan pengguna ke halaman login.
 */

export type StatusPush =
  | "tidak-didukung"
  | "perlu-home-screen"
  | "server-belum-siap"
  | "diblokir"
  | "aktif"
  | "belum-aktif";

const PERISTIWA_STATUS = "klass:status-push";

/**
 * Memberi tahu komponen lain di halaman yang sama bahwa status notifikasi berubah,
 * misalnya popup ajakan mengaktifkan notifikasi saat tombol di Profil sedang tampil.
 */
export function kabarkanStatusPush(status: StatusPush) {
  window.dispatchEvent(new CustomEvent<StatusPush>(PERISTIWA_STATUS, { detail: status }));
}

/** Berlangganan perubahan dari `kabarkanStatusPush`. Mengembalikan fungsi untuk berhenti. */
export function dengarStatusPush(saatBerubah: (status: StatusPush) => void) {
  const penangan = (e: Event) => saatBerubah((e as CustomEvent<StatusPush>).detail);
  window.addEventListener(PERISTIWA_STATUS, penangan);
  return () => window.removeEventListener(PERISTIWA_STATUS, penangan);
}

/** iPhone atau iPad. iPad dan mode desktop Safari mengaku "MacIntel", jadi dilihat dari layar sentuh. */
export function perangkatIos(): boolean {
  if (typeof navigator === "undefined") return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

/** Dibuka dari ikon Home Screen (PWA terpasang), bukan dari tab Safari biasa. */
export function terpasangSebagaiAplikasi(): boolean {
  if (typeof window === "undefined") return false;
  const standaloneIos = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return standaloneIos || window.matchMedia("(display-mode: standalone)").matches;
}

/** Browser ini bisa menerima push? `false` di Safari iPhone yang belum di-"Add to Home Screen". */
export function pushDidukung(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

function keUint8Array(base64Url: string) {
  const base64 = (base64Url + "=".repeat((4 - (base64Url.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  return Uint8Array.from(atob(base64), (huruf) => huruf.charCodeAt(0));
}

async function ambilKunciPublik(): Promise<string | null> {
  const { data } = await api<PushPublicKeyDto>("/push-subscriptions/public-key", {
    alihkanSaat401: false,
  });
  return data.publicKey;
}

async function simpanLangganan(langganan: PushSubscription) {
  const json = langganan.toJSON();
  await api<PushSubscriptionDto>("/push-subscriptions", {
    method: "POST",
    alihkanSaat401: false,
    body: JSON.stringify({
      endpoint: json.endpoint,
      p256dh: json.keys?.p256dh,
      auth: json.keys?.auth,
    }),
  });
}

/**
 * Membaca keadaan notifikasi di perangkat ini tanpa meminta izin.
 * Bila sudah berlangganan, langganannya dikirim ulang ke server (aman diulang), supaya
 * perangkat tetap terdaftar walaupun barisnya di database sempat terhapus.
 */
export async function bacaStatusPush(): Promise<StatusPush> {
  if (!pushDidukung()) {
    return perangkatIos() && !terpasangSebagaiAplikasi() ? "perlu-home-screen" : "tidak-didukung";
  }

  if (!(await ambilKunciPublik())) return "server-belum-siap";
  if (Notification.permission === "denied") return "diblokir";

  const registrasi = await navigator.serviceWorker.getRegistration("/");
  const langganan = await registrasi?.pushManager.getSubscription();
  if (!langganan || Notification.permission !== "granted") return "belum-aktif";

  await simpanLangganan(langganan);
  return "aktif";
}

/** Panggil HANYA dari klik tombol. iOS menolak permintaan izin yang tidak berasal dari klik. */
export async function aktifkanNotifikasi(): Promise<StatusPush> {
  if (!pushDidukung()) {
    return perangkatIos() && !terpasangSebagaiAplikasi() ? "perlu-home-screen" : "tidak-didukung";
  }

  // Izin diminta paling awal, sebelum `await` lain, supaya iOS masih menganggapnya
  // bagian dari klik pengguna.
  const izin = await Notification.requestPermission();
  if (izin === "denied") return "diblokir";
  if (izin !== "granted") return "belum-aktif";

  const kunciPublik = await ambilKunciPublik();
  if (!kunciPublik) return "server-belum-siap";

  await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  // `subscribe()` butuh service worker yang sudah aktif.
  const registrasi = await navigator.serviceWorker.ready;

  let langganan: PushSubscription;
  try {
    langganan =
      (await registrasi.pushManager.getSubscription()) ??
      (await registrasi.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keUint8Array(kunciPublik),
      }));
  } catch (galat) {
    console.error("pushManager.subscribe gagal:", galat);
    throw new Error(await pesanGagalBerlangganan(galat));
  }

  await simpanLangganan(langganan);
  return "aktif";
}

/** Brave menyediakan `navigator.brave.isBrave()`; browser lain tidak punya. */
async function browserBrave(): Promise<boolean> {
  const brave = (navigator as Navigator & { brave?: { isBrave?: () => Promise<boolean> } }).brave;
  try {
    return Boolean(await brave?.isBrave?.());
  } catch {
    return false;
  }
}

/**
 * Pesan untuk galat `pushManager.subscribe()`. Galat ini terjadi di browser, sebelum
 * apa pun dikirim ke server, jadi penyebabnya hampir selalu pengaturan browser.
 */
async function pesanGagalBerlangganan(galat: unknown): Promise<string> {
  const nama = galat instanceof DOMException ? galat.name : "";

  if (nama === "AbortError" || nama === "NotAllowedError") {
    // Chromium memakai layanan push Google. Brave mematikannya secara bawaan.
    if (await browserBrave()) {
      return 'Brave mematikan layanan push. Buka brave://settings/privacy, aktifkan "Use Google services for push messaging", muat ulang halaman, lalu coba lagi.';
    }
    return "Layanan push browser ini tidak tersedia. Coba Chrome, Edge, Firefox, atau Safari terbaru.";
  }
  if (nama === "InvalidStateError" || nama === "InvalidAccessError") {
    return "Langganan lama di browser ini tidak cocok dengan server. Hapus data situs Klass di pengaturan browser, lalu coba lagi.";
  }
  return "Notifikasi gagal diaktifkan di browser ini. Coba lagi atau pakai browser lain.";
}

/** Berhenti menerima notifikasi di perangkat ini. Dipanggil juga sebelum logout. */
export async function matikanNotifikasi(): Promise<void> {
  if (!pushDidukung()) return;

  const registrasi = await navigator.serviceWorker.getRegistration("/");
  const langganan = await registrasi?.pushManager.getSubscription();
  if (!langganan) return;

  try {
    await api<null>("/push-subscriptions", {
      method: "DELETE",
      alihkanSaat401: false,
      body: JSON.stringify({ endpoint: langganan.endpoint }),
    });
  } finally {
    // Tetap dicabut di browser walaupun server gagal, supaya perangkat tidak menerima lagi.
    await langganan.unsubscribe();
  }
}
