import "server-only";

import { PayloadTooLargeError, ValidationError } from "./errors";

/** Batas body JSON. Body terbesar yang sah (tema, tugas) hanya beberapa KB. */
export const MAX_JSON_BYTES = 100 * 1024;

/**
 * Membaca seluruh body, tetapi berhenti begitu melewati `batas` byte.
 *
 * `req.json()` dan `req.formData()` membaca body tanpa batas ke memori. Fungsi ini
 * menolak lebih awal: lewat `Content-Length` bila ada, dan lewat hitungan byte
 * selama membaca, karena header itu bisa saja tidak dikirim atau berbohong.
 */
async function readLimited(req: Request, batas: number): Promise<Uint8Array<ArrayBuffer>> {
  const pesan = `Data yang dikirim maksimal ${Math.round(batas / 1024)} KB.`;

  const panjang = Number(req.headers.get("content-length"));
  if (Number.isFinite(panjang) && panjang > batas) throw new PayloadTooLargeError(pesan);
  if (!req.body) return new Uint8Array();

  const bagian: Uint8Array[] = [];
  let total = 0;
  const pembaca = req.body.getReader();
  for (;;) {
    const { done, value } = await pembaca.read();
    if (done) break;
    total += value.byteLength;
    if (total > batas) {
      await pembaca.cancel();
      throw new PayloadTooLargeError(pesan);
    }
    bagian.push(value);
  }

  const hasil = new Uint8Array(total);
  let posisi = 0;
  for (const potong of bagian) {
    hasil.set(potong, posisi);
    posisi += potong.byteLength;
  }
  return hasil;
}

/**
 * Membaca body JSON dari permintaan. Pemilik: Zaki.
 *
 * Pakai fungsi ini di `route.ts`, bukan `req.json()`. Bila body kosong atau bukan
 * JSON, `req.json()` melempar galat yang berakhir sebagai 500. Fungsi ini
 * mengubahnya menjadi 400 `VALIDATION_ERROR`, karena yang salah adalah kiriman klien.
 * Body lebih dari `MAX_JSON_BYTES` dijawab 413 `PAYLOAD_TOO_LARGE`.
 *
 * Pemakaian:
 *   export const POST = handle(async (req) => ok(await buatKelas(await readJson(req)), 201));
 *
 * Hasilnya `unknown`. Bentuknya baru diperiksa controller dengan Zod.
 */
export async function readJson(req: Request): Promise<unknown> {
  const isi = await readLimited(req, MAX_JSON_BYTES);
  try {
    return JSON.parse(new TextDecoder().decode(isi));
  } catch {
    throw new ValidationError("Body harus berupa JSON yang valid.");
  }
}

/**
 * Membaca body `multipart/form-data`, dipakai untuk unggah foto.
 * Body yang bukan formulir dijawab 400 `VALIDATION_ERROR`, sama seperti `readJson`.
 * Body lebih dari `batas` byte dijawab 413 `PAYLOAD_TOO_LARGE` sebelum dibaca penuh.
 */
export async function readForm(req: Request, batas: number): Promise<FormData> {
  const isi = await readLimited(req, batas);
  try {
    return await new Response(isi, {
      headers: { "content-type": req.headers.get("content-type") ?? "" },
    }).formData();
  } catch {
    throw new ValidationError("Body harus berupa multipart/form-data.");
  }
}

/** `true` bila permintaan dikirim sebagai formulir berkas (`multipart/form-data`). */
export function isMultipart(req: Request): boolean {
  return (req.headers.get("content-type") ?? "").toLowerCase().startsWith("multipart/form-data");
}
