"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Copy, LogOut } from "lucide-react";

import { Dialog } from "@/components/shared/dialog";
import { FieldError } from "@/components/shared/form";
import { ToastRegion, useToast } from "@/components/shared/toast";
import { TombolKertas } from "@/components/shared/tombol-kertas";
import { api, ApiError } from "@/lib/api-client";
import { hakKelas, type AksesKelas } from "@/lib/akses-kelas";

import type { KelasInfo } from "./tipe";

/**
 * Tombol salin kode undangan pada kartu kode di hero `RangkaKelas`.
 * Pembuatan kode undangan baru dipusatkan di halaman Pengaturan kelas (khusus admin).
 */
export function AksiKodeUndangan({ kodeUndangan }: { kodeUndangan: string | null }) {
  const { daftar, tampilkan, tutup } = useToast();
  const [tersalin, setTersalin] = useState(false);

  if (!kodeUndangan) return null;

  async function salin() {
    if (!kodeUndangan || typeof navigator === "undefined" || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(kodeUndangan);
      setTersalin(true);
      tampilkan("Kode undangan disalin.", "sukses");
      window.setTimeout(() => setTersalin(false), 2000);
    } catch {
      tampilkan("Gagal menyalin kode. Salin secara manual.", "error");
    }
  }

  return (
    <>
      <div className="kelas-kode__aksi">
        <TombolKertas variant="secondary" size="sm" onClick={() => void salin()}>
          {tersalin ? (
            <Check size={13} aria-hidden="true" />
          ) : (
            <Copy size={13} aria-hidden="true" />
          )}
          {tersalin ? "Tersalin" : "Salin"}
        </TombolKertas>
      </div>

      <ToastRegion daftar={daftar} saatTutup={tutup} />
    </>
  );
}

/**
 * Tombol aksi anggota pada hero kelas: Keluar kelas (`POST /classes/{id}/leave`),
 * termasuk saat kelas diarsipkan.
 *
 * Seluruh pengaturan admin (nama, kode baru, tema, mata kuliah, PJ, arsip)
 * kini dipusatkan di tab Pengaturan (`/classes/[classId]/settings`).
 */
export function AksiKelas({ kelas, akses }: { kelas: KelasInfo; akses: AksesKelas }) {
  const router = useRouter();
  const hak = hakKelas(akses);
  const { daftar, tutup } = useToast();

  const [keluarTerbuka, setKeluarTerbuka] = useState(false);
  const [memprosesKeluar, setMemprosesKeluar] = useState(false);
  const [galatAksi, setGalatAksi] = useState<string | null>(null);

  async function keluarKelas() {
    setMemprosesKeluar(true);
    setGalatAksi(null);
    try {
      await api<null>(`/classes/${kelas.id}/leave`, { method: "POST" });
      setKeluarTerbuka(false);
      router.push("/classes");
      router.refresh();
    } catch (kesalahan) {
      setGalatAksi(kesalahan instanceof ApiError ? kesalahan.message : "Gagal keluar dari kelas.");
    } finally {
      setMemprosesKeluar(false);
    }
  }

  if (!hak.sudahAnggota) return null;

  return (
    <>
      <div className="kelas-aksi-baris">
        <TombolKertas
          variant="danger"
          size="sm"
          onClick={() => {
            setGalatAksi(null);
            setKeluarTerbuka(true);
          }}
        >
          <LogOut size={14} aria-hidden="true" />
          Keluar kelas
        </TombolKertas>
      </div>

      <Dialog
        terbuka={keluarTerbuka}
        saatTutup={() => setKeluarTerbuka(false)}
        judul="Keluar dari kelas?"
      >
        <div className="kelas-dialog-form">
          <p className="kelas-dialog-teks">
            Kamu akan keluar dari <strong>{kelas.name}</strong>. Bila kamu memegang jabatan PJ di
            kelas ini, jabatan tersebut ikut dicabut. Admin terakhir tidak bisa keluar sebelum ada
            admin lain.
          </p>
          {galatAksi ? <FieldError>{galatAksi}</FieldError> : null}
          <div className="modal__footer kelas-dialog-form__aksi">
            <TombolKertas variant="secondary" size="sm" onClick={() => setKeluarTerbuka(false)}>
              Batal
            </TombolKertas>
            <TombolKertas
              variant="danger"
              size="sm"
              sedangMemproses={memprosesKeluar}
              onClick={() => void keluarKelas()}
            >
              Keluar kelas
            </TombolKertas>
          </div>
        </div>
      </Dialog>

      <ToastRegion daftar={daftar} saatTutup={tutup} />
    </>
  );
}
