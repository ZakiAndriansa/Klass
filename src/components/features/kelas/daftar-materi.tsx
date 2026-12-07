"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowUpRight, Image as ImageIcon, Link2, Plus, Search, Trash2, X } from "lucide-react";

import { Dialog } from "@/components/shared/dialog";
import {
  Field,
  FieldError,
  FieldHint,
  FieldInput,
  FieldLabel,
  FieldSelect,
} from "@/components/shared/form";
import { ToastRegion, useToast } from "@/components/shared/toast";
import { TombolKertas } from "@/components/shared/tombol-kertas";
import { api, ApiError } from "@/lib/api-client";
import { bolehKelolaSubkelas, type AksesKelas } from "@/lib/akses-kelas";
import { cn } from "@/lib/utils";
import {
  ALLOWED_PHOTO_TYPES,
  MAX_PHOTO_SIZE,
  type MaterialDto,
} from "@/types/api/material";

import { formatUkuranBerkas, pesanField } from "./bantuan";
import { IkonMateri, labelJenisMateri } from "./ikon-materi";
import type { JenisMateri, MateriItem, SubkelasItem } from "./tipe";

const semuaJenis: (JenisMateri | "Semua")[] = [
  "Semua",
  "foto",
  "pdf",
  "video",
  "slide",
  "tautan",
];

/**
 * Kumpulan materi dengan pencarian, filter subkelas, filter jenis,
 * dialog tambah materi (tautan atau unggah foto maks 5 MB), dan hapus materi
 * bagi admin kelas atau PJ subkelas terkait.
 */
export function DaftarMateri({
  kelasId,
  materi,
  subkelas,
  akses,
}: {
  kelasId: string;
  materi: MateriItem[];
  subkelas: SubkelasItem[];
  akses: AksesKelas;
}) {
  const router = useRouter();
  const { daftar: daftarToast, tampilkan, tutup } = useToast();

  const [cari, setCari] = useState("");
  const [subkelasAktif, setSubkelasAktif] = useState("Semua");
  const [jenis, setJenis] = useState<(typeof semuaJenis)[number]>("Semua");
  const [tambahTerbuka, setTambahTerbuka] = useState(false);
  const [hapusTarget, setHapusTarget] = useState<MateriItem | null>(null);
  const [menghapus, setMenghapus] = useState(false);
  const [galatHapus, setGalatHapus] = useState<string | null>(null);

  const subkelasDikelola = useMemo(
    () => subkelas.filter((item) => bolehKelolaSubkelas(akses, item.id)),
    [akses, subkelas],
  );

  const hasil = useMemo(() => {
    const kueri = cari.trim().toLowerCase();

    return materi.filter((item) => {
      const cocokSub = subkelasAktif === "Semua" || item.subclassId === subkelasAktif;
      const cocokJenis = jenis === "Semua" || item.jenis === jenis;
      const cocokCari =
        kueri.length === 0 ||
        [item.title, item.subclassName, item.uploaderName, item.fileName ?? "", item.linkUrl ?? ""]
          .join(" ")
          .toLowerCase()
          .includes(kueri);

      return cocokSub && cocokJenis && cocokCari;
    });
  }, [cari, jenis, materi, subkelasAktif]);

  const adaFilter = cari.trim().length > 0 || subkelasAktif !== "Semua" || jenis !== "Semua";

  function reset() {
    setCari("");
    setSubkelasAktif("Semua");
    setJenis("Semua");
  }

  async function hapusMateri() {
    if (!hapusTarget) return;
    setMenghapus(true);
    setGalatHapus(null);
    try {
      await api<null>(`/subclasses/${hapusTarget.subclassId}/materials/${hapusTarget.id}`, {
        method: "DELETE",
      });
      const judul = hapusTarget.title;
      setHapusTarget(null);
      router.refresh();
      tampilkan(`Materi "${judul}" dihapus.`, "sukses");
    } catch (kesalahan) {
      setGalatHapus(kesalahan instanceof ApiError ? kesalahan.message : "Gagal menghapus materi.");
    } finally {
      setMenghapus(false);
    }
  }

  return (
    <div className="kelas-materi">
      <div className="kelas-toolbar">
        <div className="kelas-cari">
          <Search size={17} aria-hidden="true" className="kelas-cari__ikon" />
          <label className="sr-only" htmlFor="cari-materi">
            Cari materi
          </label>
          <input
            id="cari-materi"
            type="search"
            className="kelas-cari__input"
            placeholder="Cari judul, subkelas, atau pengunggah…"
            value={cari}
            onChange={(e) => setCari(e.target.value)}
          />
          {cari.length > 0 ? (
            <button
              type="button"
              className="kelas-cari__hapus"
              onClick={() => setCari("")}
              aria-label="Hapus pencarian"
            >
              <X size={15} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div className="kelas-filter" role="group" aria-label="Filter subkelas">
          <button
            type="button"
            className={cn("kelas-filter__chip", subkelasAktif === "Semua" && "is-active")}
            aria-pressed={subkelasAktif === "Semua"}
            onClick={() => setSubkelasAktif("Semua")}
          >
            Semua subkelas
          </button>
          {subkelas.map((item) => (
            <button
              key={item.id}
              type="button"
              className={cn("kelas-filter__chip", subkelasAktif === item.id && "is-active")}
              aria-pressed={subkelasAktif === item.id}
              onClick={() => setSubkelasAktif(item.id)}
            >
              {item.name}
            </button>
          ))}
        </div>

        <div className="kelas-filter-jenis">
          <label htmlFor="filter-jenis-materi">Jenis</label>
          <select
            id="filter-jenis-materi"
            className="kelas-pilih"
            value={jenis}
            onChange={(e) => setJenis(e.target.value as (typeof semuaJenis)[number])}
          >
            {semuaJenis.map((item) => (
              <option key={item} value={item}>
                {item === "Semua" ? "Semua jenis" : labelJenisMateri[item]}
              </option>
            ))}
          </select>
        </div>

        {subkelasDikelola.length > 0 ? (
          <TombolKertas variant="primary" size="sm" onClick={() => setTambahTerbuka(true)}>
            <Plus size={15} aria-hidden="true" />
            Tambah materi
          </TombolKertas>
        ) : null}
      </div>

      <div className="kelas-hasil-baris">
        <p className="kelas-hasil-teks">
          <strong>{hasil.length}</strong> materi{adaFilter ? " sesuai filter" : ""}
        </p>
        {adaFilter ? (
          <button type="button" className="kelas-tombol-teks" onClick={reset}>
            Reset filter
          </button>
        ) : null}
      </div>

      {hasil.length > 0 ? (
        <div className="kelas-materi-grid">
          {hasil.map((item) => {
            const bolehHapus = bolehKelolaSubkelas(akses, item.subclassId);

            return (
              <article key={item.id} className="kelas-materi-kartu kelas-materi-kartu--wadah">
                <div className="kelas-materi-kartu__atas">
                  <span className={`kelas-materi-ikon kelas-pita--${item.warna}`}>
                    <IkonMateri jenis={item.jenis} size={19} />
                  </span>
                  <span className="kelas-lencana kelas-lencana--netral">
                    {labelJenisMateri[item.jenis]}
                  </span>
                  {item.baru ? <span className="kelas-lencana kelas-lencana--baru">Baru</span> : null}

                  <div className="kelas-materi-kartu__kanan">
                    {bolehHapus ? (
                      <button
                        type="button"
                        className="kelas-ikon-tombol kelas-ikon-tombol--bahaya"
                        aria-label={`Hapus materi ${item.title}`}
                        onClick={() => {
                          setGalatHapus(null);
                          setHapusTarget(item);
                        }}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    ) : null}
                    <Link
                      href={`/classes/${kelasId}/materials/${item.id}`}
                      aria-label={`Buka materi ${item.title}`}
                      className="kelas-materi-kartu__panah"
                    >
                      <ArrowUpRight size={17} aria-hidden="true" />
                    </Link>
                  </div>
                </div>

                <Link
                  className="kelas-materi-kartu__tautan-utama"
                  href={`/classes/${kelasId}/materials/${item.id}`}
                >
                  <h3 className="kelas-materi-kartu__judul">{item.title}</h3>
                  <p className="kelas-materi-kartu__ringkasan">
                    {item.fotoUrl
                      ? `Foto lampiran${item.fileName ? ` · ${item.fileName}` : ""}${
                          item.fileSize ? ` (${formatUkuranBerkas(item.fileSize)})` : ""
                        }`
                      : (item.linkUrl ?? "Tautan materi kelas")}
                  </p>
                </Link>

                <div className="kelas-materi-kartu__meta">
                  <span>{item.subclassName}</span>
                </div>

                <div className="kelas-materi-kartu__kaki">
                  <span>{item.uploaderName}</span>
                  <span>{item.tanggal}</span>
                </div>
              </article>
            );
          })}
        </div>
      ) : materi.length === 0 ? (
        <div className="kelas-kosong">
          <Link2 size={22} aria-hidden="true" />
          <h3>Belum ada materi di kelas ini</h3>
          <p>
            {subkelas.length === 0
              ? "Buat subkelas terlebih dahulu di beranda kelas agar materi bisa diunggah."
              : subkelasDikelola.length > 0
                ? "Tambahkan tautan (PDF, slide, video, Drive) atau unggah foto catatan papan tulis."
                : "PJ atau admin kelas belum mengunggah materi."}
          </p>
          {subkelasDikelola.length > 0 ? (
            <TombolKertas variant="primary" size="sm" onClick={() => setTambahTerbuka(true)}>
              <Plus size={15} aria-hidden="true" />
              Tambah materi pertama
            </TombolKertas>
          ) : null}
        </div>
      ) : (
        <div className="kelas-kosong">
          <Search size={22} aria-hidden="true" />
          <h3>Tidak ada materi yang cocok</h3>
          <p>Ubah kata kunci, subkelas, atau jenis materi.</p>
          <TombolKertas variant="secondary" size="sm" onClick={reset}>
            Hapus filter
          </TombolKertas>
        </div>
      )}

      <Dialog
        terbuka={tambahTerbuka}
        saatTutup={() => setTambahTerbuka(false)}
        judul="Tambah materi baru"
      >
        {tambahTerbuka ? (
          <FormTambahMateri
            subkelasDikelola={subkelasDikelola}
            subkelasAwal={
              subkelasAktif !== "Semua" &&
              subkelasDikelola.some((item) => item.id === subkelasAktif)
                ? subkelasAktif
                : (subkelasDikelola[0]?.id ?? "")
            }
            saatSelesai={(pesan) => {
              setTambahTerbuka(false);
              tampilkan(pesan, "sukses");
            }}
            saatBatal={() => setTambahTerbuka(false)}
          />
        ) : null}
      </Dialog>

      <Dialog
        terbuka={Boolean(hapusTarget)}
        saatTutup={() => setHapusTarget(null)}
        judul="Hapus materi?"
      >
        {hapusTarget ? (
          <div className="kelas-dialog-form">
            <p className="kelas-dialog-teks">
              Materi <strong>{hapusTarget.title}</strong> akan dihapus permanen dari subkelas{" "}
              <strong>{hapusTarget.subclassName}</strong>.
            </p>
            {galatHapus ? <FieldError>{galatHapus}</FieldError> : null}
            <div className="modal__footer kelas-dialog-form__aksi">
              <TombolKertas variant="secondary" size="sm" onClick={() => setHapusTarget(null)}>
                Batal
              </TombolKertas>
              <TombolKertas
                variant="danger"
                size="sm"
                sedangMemproses={menghapus}
                onClick={() => void hapusMateri()}
              >
                Hapus materi
              </TombolKertas>
            </div>
          </div>
        ) : null}
      </Dialog>

      <ToastRegion daftar={daftarToast} saatTutup={tutup} />
    </div>
  );
}

function FormTambahMateri({
  subkelasDikelola,
  subkelasAwal,
  saatSelesai,
  saatBatal,
}: {
  subkelasDikelola: SubkelasItem[];
  subkelasAwal: string;
  saatSelesai: (pesan: string) => void;
  saatBatal: () => void;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"tautan" | "foto">("tautan");
  const [subclassId, setSubclassId] = useState(subkelasAwal);
  const [title, setTitle] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [salahJudul, setSalahJudul] = useState<string | null>(null);
  const [salahTautan, setSalahTautan] = useState<string | null>(null);
  const [salahFile, setSalahFile] = useState<string | null>(null);

  const judulRapi = title.trim();
  const tautanRapi = linkUrl.trim();
  const bolehSimpan =
    Boolean(subclassId) &&
    judulRapi.length >= 1 &&
    judulRapi.length <= 150 &&
    (mode === "tautan" ? tautanRapi.length > 0 : file !== null && !salahFile);

  function pilihBerkas(berkas: File | null) {
    setSalahFile(null);
    setFile(berkas);
    if (!berkas) return;

    if (berkas.size === 0) {
      setSalahFile("Foto tidak boleh kosong.");
      return;
    }
    if (berkas.size > MAX_PHOTO_SIZE) {
      setSalahFile("Ukuran foto maksimal 5 MB.");
      return;
    }
    if (!(ALLOWED_PHOTO_TYPES as readonly string[]).includes(berkas.type)) {
      setSalahFile(
        "Hanya foto JPG, PNG, WEBP, atau GIF. Video dan berkas lain kirim sebagai tautan.",
      );
    }
  }

  async function simpan(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!bolehSimpan) return;

    setMenyimpan(true);
    setGalat(null);
    setSalahJudul(null);
    setSalahTautan(null);
    setSalahFile(null);

    try {
      if (mode === "tautan") {
        const { data } = await api<MaterialDto>(`/subclasses/${subclassId}/materials`, {
          method: "POST",
          body: JSON.stringify({
            title: judulRapi,
            linkUrl: tautanRapi,
          }),
        });
        router.refresh();
        saatSelesai(`Materi tautan "${data.title}" ditambahkan.`);
      } else if (file) {
        const form = new FormData();
        form.append("title", judulRapi);
        form.append("file", file);

        const { data } = await api<MaterialDto>(`/subclasses/${subclassId}/materials`, {
          method: "POST",
          body: form,
        });
        router.refresh();
        saatSelesai(`Materi foto "${data.title}" diunggah.`);
      }
    } catch (kesalahan) {
      if (kesalahan instanceof ApiError) {
        const pJudul = pesanField(kesalahan.details, "title");
        const pTautan = pesanField(kesalahan.details, "linkUrl");
        const pFile = pesanField(kesalahan.details, "file");
        if (pJudul) setSalahJudul(pJudul);
        if (pTautan) setSalahTautan(pTautan);
        if (pFile) setSalahFile(pFile);
        if (!pJudul && !pTautan && !pFile) setGalat(kesalahan.message);
      } else {
        setGalat("Tidak bisa menghubungi server. Coba lagi.");
      }
    } finally {
      setMenyimpan(false);
    }
  }

  return (
    <form className="kelas-dialog-form" onSubmit={simpan}>
      <div className="papan__tablist" role="group" aria-label="Jenis materi baru">
        <button
          type="button"
          className={cn("papan__tab", mode === "tautan" && "is-active")}
          aria-pressed={mode === "tautan"}
          onClick={() => {
            setMode("tautan");
            setGalat(null);
          }}
        >
          <Link2 size={14} aria-hidden="true" />
          Tautan
        </button>
        <button
          type="button"
          className={cn("papan__tab", mode === "foto" && "is-active")}
          aria-pressed={mode === "foto"}
          onClick={() => {
            setMode("foto");
            setGalat(null);
          }}
        >
          <ImageIcon size={14} aria-hidden="true" />
          Unggah foto
        </button>
      </div>

      <Field>
        <FieldLabel htmlFor="materi-subkelas">Subkelas / Mata kuliah</FieldLabel>
        <FieldSelect
          id="materi-subkelas"
          value={subclassId}
          onChange={(e) => setSubclassId(e.target.value)}
        >
          {subkelasDikelola.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </FieldSelect>
      </Field>

      <Field salah={Boolean(salahJudul)}>
        <FieldLabel htmlFor="materi-judul">Judul materi</FieldLabel>
        <FieldInput
          id="materi-judul"
          value={title}
          maxLength={150}
          placeholder="Contoh: Slide Pertemuan 4 — Normalisasi"
          autoFocus
          onChange={(e) => setTitle(e.target.value)}
        />
        {salahJudul ? (
          <FieldError>{salahJudul}</FieldError>
        ) : (
          <FieldHint>Maksimal 150 karakter.</FieldHint>
        )}
      </Field>

      {mode === "tautan" ? (
        <Field salah={Boolean(salahTautan)}>
          <FieldLabel htmlFor="materi-tautan">Tautan (URL)</FieldLabel>
          <FieldInput
            id="materi-tautan"
            type="url"
            inputMode="url"
            maxLength={2048}
            placeholder="https://drive.google.com/…"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
          />
          {salahTautan ? (
            <FieldError>{salahTautan}</FieldError>
          ) : (
            <FieldHint>
              Harus alamat http atau https yang lengkap (PDF, Google Drive, YouTube, slide, dll.).
            </FieldHint>
          )}
        </Field>
      ) : (
        <Field salah={Boolean(salahFile)}>
          <FieldLabel htmlFor="materi-foto">Berkas foto</FieldLabel>
          <input
            id="materi-foto"
            type="file"
            className="field__input"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={(e) => pilihBerkas(e.target.files?.[0] ?? null)}
          />
          {salahFile ? (
            <FieldError>{salahFile}</FieldError>
          ) : (
            <FieldHint>
              {file
                ? `${file.name} (${formatUkuranBerkas(file.size)})`
                : "Maksimal 5 MB, format JPG, PNG, WEBP, atau GIF."}
            </FieldHint>
          )}
        </Field>
      )}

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
          {mode === "tautan" ? "Simpan materi" : "Unggah foto"}
        </TombolKertas>
      </div>
    </form>
  );
}
