"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Archive, Check, Copy, LogOut, RefreshCw, RotateCcw, Settings } from "lucide-react";

import { Dialog } from "@/components/shared/dialog";
import {
  Field,
  FieldError,
  FieldHint,
  FieldInput,
  FieldLabel,
  Toggle,
} from "@/components/shared/form";
import { ToastRegion, useToast } from "@/components/shared/toast";
import { TombolKertas } from "@/components/shared/tombol-kertas";
import { api, ApiError } from "@/lib/api-client";
import { hakKelas, type AksesKelas } from "@/lib/akses-kelas";
import type { ClassDto } from "@/types/api/class";

import { AturTemaKelas } from "./atur-tema-kelas";
import { pesanField } from "./bantuan";
import type { KelasInfo } from "./tipe";

/**
 * Tombol salin kode undangan (dan buat ulang kode khusus admin kelas aktif).
 * Dipasang di kartu kode undangan pada hero `RangkaKelas`.
 */
export function AksiKodeUndangan({
  classId,
  kodeUndangan,
  bolehAtur,
}: {
  classId: string;
  kodeUndangan: string | null;
  bolehAtur: boolean;
}) {
  const router = useRouter();
  const { daftar, tampilkan, tutup } = useToast();
  const [tersalin, setTersalin] = useState(false);
  const [membuatKode, setMembuatKode] = useState(false);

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

  async function buatKodeBaru() {
    setMembuatKode(true);
    try {
      const { data } = await api<ClassDto>(`/classes/${classId}`, {
        method: "PATCH",
        body: JSON.stringify({ regenerateInviteCode: true }),
      });
      router.refresh();
      tampilkan(`Kode undangan diperbarui menjadi ${data.inviteCode ?? "baru"}.`, "sukses");
    } catch (kesalahan) {
      tampilkan(
        kesalahan instanceof ApiError ? kesalahan.message : "Gagal memperbarui kode undangan.",
        "error",
      );
    } finally {
      setMembuatKode(false);
    }
  }

  return (
    <>
      <div className="kelas-kode__aksi">
        {kodeUndangan ? (
          <TombolKertas variant="secondary" size="sm" onClick={() => void salin()}>
            {tersalin ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
            {tersalin ? "Tersalin" : "Salin"}
          </TombolKertas>
        ) : null}

        {bolehAtur ? (
          <TombolKertas
            variant="ghost"
            size="sm"
            sedangMemproses={membuatKode}
            onClick={() => void buatKodeBaru()}
          >
            <RefreshCw size={13} aria-hidden="true" />
            Kode baru
          </TombolKertas>
        ) : null}
      </div>

      <ToastRegion daftar={daftar} saatTutup={tutup} />
    </>
  );
}

/**
 * Tombol aksi tingkat kelas pada beranda kelas:
 * - Admin kelas aktif: Pengaturan kelas (`PATCH /classes/{id}`) dan Arsipkan (`POST /classes/{id}/archive`).
 * - Semua anggota: Keluar kelas (`POST /classes/{id}/leave`), termasuk saat kelas diarsipkan.
 */
export function AksiKelas({
  kelas,
  akses,
  isSuperadmin = false,
}: {
  kelas: KelasInfo;
  akses: AksesKelas;
  isSuperadmin?: boolean;
}) {
  const router = useRouter();
  const hak = hakKelas(akses);
  const { daftar, tampilkan, tutup } = useToast();

  const [pengaturanTerbuka, setPengaturanTerbuka] = useState(false);
  const [arsipTerbuka, setArsipTerbuka] = useState(false);
  const [keluarTerbuka, setKeluarTerbuka] = useState(false);
  const [memprosesArsip, setMemprosesArsip] = useState(false);
  const [memprosesKeluar, setMemprosesKeluar] = useState(false);
  const [meresetTema, setMeresetTema] = useState(false);
  const [galatAksi, setGalatAksi] = useState<string | null>(null);

  async function resetTemaSuperadmin() {
    setMeresetTema(true);
    try {
      await api<ClassDto>(`/classes/${kelas.id}/theme`, { method: "DELETE" });
      router.refresh();
      tampilkan("Tema kelas dikembalikan ke bawaan Klass.", "sukses");
    } catch (kesalahan) {
      tampilkan(
        kesalahan instanceof ApiError ? kesalahan.message : "Gagal mereset tema kelas.",
        "error",
      );
    } finally {
      setMeresetTema(false);
    }
  }

  async function arsipkan() {
    setMemprosesArsip(true);
    setGalatAksi(null);
    try {
      await api<ClassDto>(`/classes/${kelas.id}/archive`, { method: "POST" });
      setArsipTerbuka(false);
      router.refresh();
      tampilkan("Kelas berhasil diarsipkan. Isi kelas sekarang hanya bisa dibaca.", "sukses");
    } catch (kesalahan) {
      setGalatAksi(
        kesalahan instanceof ApiError ? kesalahan.message : "Gagal mengarsipkan kelas.",
      );
    } finally {
      setMemprosesArsip(false);
    }
  }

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

  const bolehResetTema = isSuperadmin && kelas.style !== null;
  if (!hak.bolehAturKelas && !hak.sudahAnggota && !bolehResetTema) return null;

  return (
    <>
      <div className="kelas-aksi-baris">
        {hak.bolehAturKelas ? (
          <>
            <TombolKertas
              variant="secondary"
              size="sm"
              onClick={() => setPengaturanTerbuka(true)}
            >
              <Settings size={14} aria-hidden="true" />
              Pengaturan kelas
            </TombolKertas>
            <AturTemaKelas kelas={kelas} />
            <TombolKertas
              variant="ghost"
              size="sm"
              onClick={() => {
                setGalatAksi(null);
                setArsipTerbuka(true);
              }}
            >
              <Archive size={14} aria-hidden="true" />
              Arsipkan
            </TombolKertas>
          </>
        ) : null}

        {bolehResetTema ? (
          <TombolKertas
            variant="ghost"
            size="sm"
            sedangMemproses={meresetTema}
            onClick={() => void resetTemaSuperadmin()}
          >
            <RotateCcw size={14} aria-hidden="true" />
            Reset tema
          </TombolKertas>
        ) : null}

        {hak.sudahAnggota ? (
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
        ) : null}
      </div>

      <Dialog
        terbuka={pengaturanTerbuka}
        saatTutup={() => setPengaturanTerbuka(false)}
        judul="Pengaturan kelas"
      >
        {pengaturanTerbuka ? (
          <FormPengaturanKelas
            kelas={kelas}
            saatSelesai={(pesan) => {
              setPengaturanTerbuka(false);
              tampilkan(pesan, "sukses");
            }}
            saatBatal={() => setPengaturanTerbuka(false)}
          />
        ) : null}
      </Dialog>

      <Dialog
        terbuka={arsipTerbuka}
        saatTutup={() => setArsipTerbuka(false)}
        judul="Arsipkan kelas ini?"
      >
        <div className="kelas-dialog-form">
          <p className="kelas-dialog-teks">
            Setelah <strong>{kelas.name}</strong> diarsipkan, semua materi, jadwal, tugas, dan
            daftar anggota tetap bisa dibaca, tetapi tidak bisa diubah lagi. Tindakan arsip tidak
            bisa dibatalkan.
          </p>
          {galatAksi ? <FieldError>{galatAksi}</FieldError> : null}
          <div className="modal__footer kelas-dialog-form__aksi">
            <TombolKertas variant="secondary" size="sm" onClick={() => setArsipTerbuka(false)}>
              Batal
            </TombolKertas>
            <TombolKertas
              variant="danger"
              size="sm"
              sedangMemproses={memprosesArsip}
              onClick={() => void arsipkan()}
            >
              Ya, arsipkan kelas
            </TombolKertas>
          </div>
        </div>
      </Dialog>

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

function FormPengaturanKelas({
  kelas,
  saatSelesai,
  saatBatal,
}: {
  kelas: KelasInfo;
  saatSelesai: (pesan: string) => void;
  saatBatal: () => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(kelas.name);
  const [isListed, setIsListed] = useState(kelas.isListed);
  const [memberLimit, setMemberLimit] = useState(
    kelas.memberLimit !== null ? String(kelas.memberLimit) : "",
  );
  const [regenerasiKode, setRegenerasiKode] = useState(false);
  const [menyimpan, setMenyimpan] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [salahNama, setSalahNama] = useState<string | null>(null);
  const [salahBatas, setSalahBatas] = useState<string | null>(null);

  const namaRapi = name.trim();
  const batasRapi = memberLimit.trim();
  const batasNilai = batasRapi === "" ? null : Number(batasRapi);
  const batasSah =
    batasNilai === null || (Number.isInteger(batasNilai) && batasNilai >= 1 && batasNilai <= 10000);

  const adaPerubahan =
    namaRapi !== kelas.name ||
    isListed !== kelas.isListed ||
    batasNilai !== kelas.memberLimit ||
    regenerasiKode;

  const bolehSimpan = namaRapi.length >= 3 && namaRapi.length <= 50 && batasSah && adaPerubahan;

  async function simpan(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!bolehSimpan) return;

    setMenyimpan(true);
    setGalat(null);
    setSalahNama(null);
    setSalahBatas(null);

    const payload: Record<string, unknown> = {};
    if (namaRapi !== kelas.name) payload.name = namaRapi;
    if (isListed !== kelas.isListed) payload.isListed = isListed;
    if (batasNilai !== kelas.memberLimit) payload.memberLimit = batasNilai;
    if (regenerasiKode) payload.regenerateInviteCode = true;

    try {
      const { data } = await api<ClassDto>(`/classes/${kelas.id}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      router.refresh();
      saatSelesai(`Pengaturan kelas "${data.name}" disimpan.`);
    } catch (kesalahan) {
      if (kesalahan instanceof ApiError) {
        const pNama = pesanField(kesalahan.details, "name");
        const pBatas = pesanField(kesalahan.details, "memberLimit");
        if (pNama) setSalahNama(pNama);
        if (pBatas) setSalahBatas(pBatas);
        if (!pNama && !pBatas) setGalat(kesalahan.message);
      } else {
        setGalat("Tidak bisa menghubungi server. Coba lagi.");
      }
    } finally {
      setMenyimpan(false);
    }
  }

  return (
    <form className="kelas-dialog-form" onSubmit={simpan}>
      <Field salah={Boolean(salahNama)}>
        <FieldLabel htmlFor="ubah-nama-kelas">Nama kelas</FieldLabel>
        <FieldInput
          id="ubah-nama-kelas"
          value={name}
          maxLength={50}
          onChange={(e) => setName(e.target.value)}
        />
        {salahNama ? (
          <FieldError>{salahNama}</FieldError>
        ) : (
          <FieldHint>3–50 karakter.</FieldHint>
        )}
      </Field>

      <Field salah={Boolean(salahBatas)}>
        <FieldLabel htmlFor="ubah-batas-anggota">Batas anggota (opsional)</FieldLabel>
        <FieldInput
          id="ubah-batas-anggota"
          type="number"
          min={1}
          max={10000}
          placeholder="Kosongkan untuk tanpa batas"
          value={memberLimit}
          onChange={(e) => setMemberLimit(e.target.value)}
        />
        {salahBatas ? (
          <FieldError>{salahBatas}</FieldError>
        ) : (
          <FieldHint>
            Anggota lama tetap aman walau batas diturunkan; hanya pendaftar baru yang ditolak.
          </FieldHint>
        )}
      </Field>

      <Toggle
        id="ubah-terdaftar-kelas"
        checked={isListed}
        onChange={(e) => setIsListed(e.target.checked)}
        label="Tampilkan di daftar kelas terdaftar (orang bisa mencari & gabung tanpa kode)"
      />

      <Toggle
        id="ubah-regenerasi-kode"
        checked={regenerasiKode}
        onChange={(e) => setRegenerasiKode(e.target.checked)}
        label="Buat kode undangan baru (kode lama langsung tidak berlaku)"
      />

      {galat ? <FieldError>{galat}</FieldError> : null}

      <div className="modal__footer kelas-dialog-form__aksi">
        <TombolKertas variant="secondary" size="sm" onClick={saatBatal}>
          Batal
        </TombolKertas>
        <TombolKertas
          type="submit"
          variant="primary"
          size="sm"
          sedangMemproses={menyimpan}
          disabled={!bolehSimpan}
        >
          Simpan perubahan
        </TombolKertas>
      </div>
    </form>
  );
}
