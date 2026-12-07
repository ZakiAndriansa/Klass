import "server-only";
import { randomInt } from "node:crypto";

/**
 * Pembuat kode undangan kelas. Pemilik: Zaki.
 *
 * Kode dibuat server, bukan diketik admin, supaya tidak bisa ditebak. Bentuknya
 * `XXXX-XXXX`: 8 karakter acak dari 31 huruf dan angka, tanpa yang mudah tertukar
 * (0 dan O, 1, I, dan L). Kemungkinannya sekitar 850 miliar kombinasi.
 */
const HURUF = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

export function generateInviteCode(): string {
  let kode = "";
  for (let i = 0; i < 8; i++) {
    if (i === 4) kode += "-";
    kode += HURUF[randomInt(HURUF.length)];
  }
  return kode;
}

/**
 * Membandingkan kode undangan tanpa membedakan huruf besar dan kecil, sama seperti
 * kolom `invite_code` di MySQL. Kode lama yang dulu diketik admin bisa berhuruf kecil.
 */
export function sameInviteCode(kodeKelas: string | null, kiriman: string | undefined): boolean {
  if (!kodeKelas || kiriman === undefined) return false;
  return kodeKelas.toUpperCase() === kiriman.toUpperCase();
}
