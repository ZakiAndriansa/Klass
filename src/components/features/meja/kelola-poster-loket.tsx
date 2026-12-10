"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowDown, ArrowUp, Image as ImageIcon, Pencil, Plus, Trash2 } from "lucide-react";

import { Dialog } from "@/components/shared/dialog";
import {
  Field,
  FieldError,
  FieldHint,
  FieldInput,
  FieldLabel,
  Toggle,
} from "@/components/shared/form";
import { Lencana } from "@/components/shared/lencana";
import { ChipTautan } from "@/components/shared/tautan-ringkas";
import { ToastRegion, useToast } from "@/components/shared/toast";
import { TombolKertas } from "@/components/shared/tombol-kertas";
import { api, ApiError } from "@/lib/api-client";
import { kenaliTautan } from "@/lib/tautan-ringkas";
import type { PosterDto } from "@/types/api/poster";

function pesanField(details: unknown, field: string): string | null {
  if (!details || typeof details !== "object") return null;
  const nilai = (details as Record<string, unknown>)[field];
  if (!Array.isArray(nilai) || nilai.length === 0) return null;
  return typeof nilai[0] === "string" ? nilai[0] : null;
}

/**
 * Manajemen poster halaman utama (F11) untuk superadmin di Loket:
 * - Tambah poster (`POST /api/v1/posters`)
 * - Ubah judul, URL gambar, status aktif (`PATCH /api/v1/posters/{posterId}`)
 * - Atur urutan tampil (`POST /api/v1/posters/reorder`)
 * - Hapus poster (`DELETE /api/v1/posters/{posterId}`)
 */
export function KelolaPosterLoket({ poster }: { poster: PosterDto[] }) {
  const router = useRouter();
  const { daftar: toast, tampilkan, tutup } = useToast();
  const [tambahTerbuka, setTambahTerbuka] = useState(false);
  const [ubahTarget, setUbahTarget] = useState<PosterDto | null>(null);
  const [hapusTarget, setHapusTarget] = useState<PosterDto | null>(null);
  const [memprosesId, setMemprosesId] = useState<string | null>(null);
  const [mengurutkan, setMengurutkan] = useState(false);
  const [galatHapus, setGalatHapus] = useState<string | null>(null);

  async function geserUrutan(indeks: number, arah: -1 | 1) {
    const targetIndeks = indeks + arah;
    if (targetIndeks < 0 || targetIndeks >= poster.length) return;

    const salinan = [...poster];
    const [dipindah] = salinan.splice(indeks, 1);
    salinan.splice(targetIndeks, 0, dipindah);

    setMengurutkan(true);
    try {
      await api<null>("/posters/reorder", {
        method: "POST",
        body: JSON.stringify({
          items: salinan.map((item, posisi) => ({ id: item.id, sortOrder: posisi })),
        }),
      });
      router.refresh();
      tampilkan("Urutan poster diperbarui.", "sukses");
    } catch (kesalahan) {
      tampilkan(
        kesalahan instanceof ApiError ? kesalahan.message : "Gagal mengubah urutan poster.",
        "error",
      );
    } finally {
      setMengurutkan(false);
    }
  }

  async function toggleAktif(item: PosterDto) {
    setMemprosesId(item.id);
    try {
      await api<PosterDto>(`/posters/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !item.isActive }),
      });
      router.refresh();
      tampilkan(
        `Poster "${item.title}" ${item.isActive ? "dinonaktifkan" : "diaktifkan"}.`,
        "sukses",
      );
    } catch (kesalahan) {
      tampilkan(
        kesalahan instanceof ApiError ? kesalahan.message : "Gagal mengubah status poster.",
        "error",
      );
    } finally {
      setMemprosesId(null);
    }
  }

  async function hapusPoster() {
    if (!hapusTarget) return;
    setMemprosesId(hapusTarget.id);
    setGalatHapus(null);
    try {
      await api<null>(`/posters/${hapusTarget.id}`, { method: "DELETE" });
      const judul = hapusTarget.title;
      setHapusTarget(null);
      router.refresh();
      tampilkan(`Poster "${judul}" dihapus.`, "info");
    } catch (kesalahan) {
      setGalatHapus(kesalahan instanceof ApiError ? kesalahan.message : "Gagal menghapus poster.");
    } finally {
      setMemprosesId(null);
    }
  }

  return (
    <section className="loket-panel loket-panel--penuh" aria-labelledby="loket-poster">
      <div className="meja-panel__kepala">
        <h2 className="meja-panel__judul" id="loket-poster">
          <ImageIcon size={16} strokeWidth={2.2} aria-hidden="true" />
          Poster halaman utama
        </h2>
        <div className="loket-panel__aksi-kanan">
          <span className="meja-panel__meta">
            {poster.filter((item) => item.isActive).length} aktif / {poster.length} total
          </span>
          <TombolKertas variant="primary" size="sm" onClick={() => setTambahTerbuka(true)}>
            <Plus size={13} aria-hidden="true" />
            Tambah poster
          </TombolKertas>
        </div>
      </div>

      {poster.length > 0 ? (
        <ol className="loket-poster-daftar">
          {poster.map((item, indeks) => (
            <li key={item.id} className="loket-poster-baris">
              <div className="loket-poster-baris__thumb">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.imageUrl} alt={item.title} />
              </div>

              <div className="loket-poster-baris__info">
                <div className="loket-poster-baris__atas">
                  <strong className="loket-poster-baris__judul">{item.title}</strong>
                  <Lencana variant={item.isActive ? "success" : "default"}>
                    {item.isActive ? "Aktif" : "Nonaktif"}
                  </Lencana>
                </div>
                {kenaliTautan(item.imageUrl) ? (
                  <div className="loket-poster-baris__url">
                    <ChipTautan url={item.imageUrl} interaktif />
                  </div>
                ) : (
                  <span className="loket-poster-baris__url">{item.imageUrl}</span>
                )}
              </div>

              <div className="loket-poster-baris__aksi">
                <button
                  type="button"
                  className="loket-ikon-btn"
                  aria-label={`Naikkan urutan poster ${item.title}`}
                  disabled={indeks === 0 || mengurutkan}
                  onClick={() => void geserUrutan(indeks, -1)}
                >
                  <ArrowUp size={14} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="loket-ikon-btn"
                  aria-label={`Turunkan urutan poster ${item.title}`}
                  disabled={indeks === poster.length - 1 || mengurutkan}
                  onClick={() => void geserUrutan(indeks, 1)}
                >
                  <ArrowDown size={14} aria-hidden="true" />
                </button>
                <TombolKertas
                  variant="ghost"
                  size="sm"
                  sedangMemproses={memprosesId === item.id}
                  onClick={() => void toggleAktif(item)}
                >
                  {item.isActive ? "Nonaktifkan" : "Aktifkan"}
                </TombolKertas>
                <button
                  type="button"
                  className="loket-ikon-btn"
                  aria-label={`Ubah poster ${item.title}`}
                  onClick={() => setUbahTarget(item)}
                >
                  <Pencil size={14} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="loket-ikon-btn loket-ikon-btn--bahaya"
                  aria-label={`Hapus poster ${item.title}`}
                  onClick={() => {
                    setGalatHapus(null);
                    setHapusTarget(item);
                  }}
                >
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="meja-kosong-mini">
          Belum ada poster. Poster aktif akan tampil di bagian Papan Pengumuman halaman utama (`/`).
        </p>
      )}

      <Dialog
        terbuka={tambahTerbuka}
        saatTutup={() => setTambahTerbuka(false)}
        judul="Tambah poster baru"
      >
        {tambahTerbuka ? (
          <FormPoster
            mode="buat"
            urutanBerikutnya={poster.length}
            saatSelesai={(pesan) => {
              setTambahTerbuka(false);
              tampilkan(pesan, "sukses");
            }}
            saatBatal={() => setTambahTerbuka(false)}
          />
        ) : null}
      </Dialog>

      <Dialog
        terbuka={ubahTarget !== null}
        saatTutup={() => setUbahTarget(null)}
        judul="Ubah poster"
      >
        {ubahTarget ? (
          <FormPoster
            mode="ubah"
            awal={ubahTarget}
            urutanBerikutnya={poster.length}
            saatSelesai={(pesan) => {
              setUbahTarget(null);
              tampilkan(pesan, "sukses");
            }}
            saatBatal={() => setUbahTarget(null)}
          />
        ) : null}
      </Dialog>

      <Dialog
        terbuka={hapusTarget !== null}
        saatTutup={() => setHapusTarget(null)}
        judul="Hapus poster?"
      >
        {hapusTarget ? (
          <div className="loket-dialog-form">
            <p className="loket-dialog__ket">
              Poster <strong>{hapusTarget.title}</strong> akan dihapus permanen dari papan
              pengumuman.
            </p>
            {galatHapus ? <FieldError>{galatHapus}</FieldError> : null}
            <div className="modal__footer meja-dialog-aksi">
              <TombolKertas variant="secondary" size="sm" onClick={() => setHapusTarget(null)}>
                Batal
              </TombolKertas>
              <TombolKertas
                variant="danger"
                size="sm"
                sedangMemproses={memprosesId === hapusTarget.id}
                onClick={() => void hapusPoster()}
              >
                Hapus poster
              </TombolKertas>
            </div>
          </div>
        ) : null}
      </Dialog>

      <ToastRegion daftar={toast} saatTutup={tutup} />
    </section>
  );
}

function FormPoster({
  mode,
  awal,
  urutanBerikutnya,
  saatSelesai,
  saatBatal,
}: {
  mode: "buat" | "ubah";
  awal?: PosterDto;
  urutanBerikutnya: number;
  saatSelesai: (pesan: string) => void;
  saatBatal: () => void;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(awal?.title ?? "");
  const [imageUrl, setImageUrl] = useState(awal?.imageUrl ?? "");
  const [isActive, setIsActive] = useState(awal?.isActive ?? true);
  const [menyimpan, setMenyimpan] = useState(false);
  const [salahJudul, setSalahJudul] = useState<string | null>(null);
  const [salahUrl, setSalahUrl] = useState<string | null>(null);
  const [galat, setGalat] = useState<string | null>(null);

  const judulRapi = title.trim();
  const urlRapi = imageUrl.trim();

  async function simpan(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!judulRapi || !urlRapi) return;

    setMenyimpan(true);
    setSalahJudul(null);
    setSalahUrl(null);
    setGalat(null);

    try {
      if (mode === "buat") {
        const { data } = await api<PosterDto>("/posters", {
          method: "POST",
          body: JSON.stringify({
            title: judulRapi,
            imageUrl: urlRapi,
            isActive,
            sortOrder: urutanBerikutnya,
          }),
        });
        router.refresh();
        saatSelesai(`Poster "${data.title}" ditambahkan.`);
      } else if (awal) {
        const { data } = await api<PosterDto>(`/posters/${awal.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            title: judulRapi,
            imageUrl: urlRapi,
            isActive,
          }),
        });
        router.refresh();
        saatSelesai(`Poster "${data.title}" diperbarui.`);
      }
    } catch (kesalahan) {
      if (kesalahan instanceof ApiError) {
        const pJudul = pesanField(kesalahan.details, "title");
        const pUrl = pesanField(kesalahan.details, "imageUrl");
        if (pJudul) setSalahJudul(pJudul);
        if (pUrl) setSalahUrl(pUrl);
        if (!pJudul && !pUrl) setGalat(kesalahan.message);
      } else {
        setGalat("Tidak bisa menghubungi server. Coba lagi.");
      }
    } finally {
      setMenyimpan(false);
    }
  }

  return (
    <form className="loket-dialog-form" onSubmit={simpan}>
      <Field salah={Boolean(salahJudul)}>
        <FieldLabel htmlFor="poster-judul">Judul poster</FieldLabel>
        <FieldInput
          id="poster-judul"
          maxLength={150}
          placeholder="Contoh: Sesi Kenalan Klass 2026"
          value={title}
          autoFocus
          onChange={(e) => setTitle(e.target.value)}
        />
        {salahJudul ? <FieldError>{salahJudul}</FieldError> : null}
      </Field>

      <Field salah={Boolean(salahUrl)}>
        <FieldLabel htmlFor="poster-url">URL gambar poster</FieldLabel>
        <FieldInput
          id="poster-url"
          type="url"
          inputMode="url"
          maxLength={2048}
          placeholder="https://…"
          value={imageUrl}
          onChange={(e) => setImageUrl(e.target.value)}
        />
        {salahUrl ? (
          <FieldError>{salahUrl}</FieldError>
        ) : (
          <FieldHint>Harus tautan http atau https yang lengkap menuju berkas gambar.</FieldHint>
        )}
      </Field>

      <Toggle
        id="poster-aktif"
        checked={isActive}
        onChange={(e) => setIsActive(e.target.checked)}
        label="Tampilkan di halaman utama (aktif)"
      />

      {galat ? <FieldError>{galat}</FieldError> : null}

      <div className="modal__footer meja-dialog-aksi">
        <TombolKertas variant="secondary" size="sm" onClick={saatBatal}>
          Batal
        </TombolKertas>
        <TombolKertas
          type="submit"
          variant="primary"
          size="sm"
          sedangMemproses={menyimpan}
          disabled={!judulRapi || !urlRapi}
        >
          {mode === "buat" ? "Tambah poster" : "Simpan"}
        </TombolKertas>
      </div>
    </form>
  );
}
