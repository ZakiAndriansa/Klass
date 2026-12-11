"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronRight,
  Crop,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Link2,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";

import { Dialog } from "@/components/shared/dialog";
import { EditorFoto, type PilihanRasio } from "@/components/shared/editor-foto";
import { ChipTautan, TeksDenganTautan } from "@/components/shared/tautan-ringkas";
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
import { ALLOWED_PHOTO_TYPES, MAX_PHOTO_SIZE, type MaterialDto } from "@/types/api/material";

import { formatUkuranBerkas, gayaWarnaSubkelas, pesanField } from "./bantuan";
import { IkonMateri, labelJenisMateri } from "./ikon-materi";
import type { JenisMateri, MateriItem, SubkelasItem } from "./tipe";

const semuaJenis: (JenisMateri | "Semua")[] = ["Semua", "foto", "pdf", "video", "slide", "tautan"];

/**
 * Halaman Materi berbasis folder subkelas:
 * 1. Tampilan awal menampilkan pilihan subkelas (masing-masing dengan warna asli,
 *    jumlah materi, PJ, dan materi terbaru) agar materi lintas mata kuliah tidak tercampur.
 * 2. Setelah subkelas dipilih, tampil daftar materi khusus subkelas tersebut lengkap
 *    dengan pencarian, filter jenis, switcher cepat antar-subkelas, dan tombol tambah materi.
 */
export function DaftarMateri({
  kelasId,
  materi,
  subkelas,
  akses,
  subkelasAwalId = null,
}: {
  kelasId: string;
  materi: MateriItem[];
  subkelas: SubkelasItem[];
  akses: AksesKelas;
  subkelasAwalId?: string | null;
}) {
  const router = useRouter();
  const { daftar: daftarToast, tampilkan, tutup } = useToast();

  const [subkelasTerpilihId, setSubkelasTerpilihId] = useState<string | null>(subkelasAwalId);
  const [cariSubkelas, setCariSubkelas] = useState("");
  const [cari, setCari] = useState("");
  const [jenis, setJenis] = useState<(typeof semuaJenis)[number]>("Semua");
  const [tambahTerbuka, setTambahTerbuka] = useState(false);
  const [hapusTarget, setHapusTarget] = useState<MateriItem | null>(null);
  const [menghapus, setMenghapus] = useState(false);
  const [galatHapus, setGalatHapus] = useState<string | null>(null);

  const subkelasDikelola = useMemo(
    () => subkelas.filter((item) => bolehKelolaSubkelas(akses, item.id)),
    [akses, subkelas],
  );

  const materiPerSubkelas = useMemo(() => {
    const peta = new Map<string, MateriItem[]>();
    for (const item of materi) {
      const daftar = peta.get(item.subclassId) ?? [];
      daftar.push(item);
      peta.set(item.subclassId, daftar);
    }
    return peta;
  }, [materi]);

  const subkelasAktif = useMemo(
    () => (subkelasTerpilihId ? (subkelas.find((s) => s.id === subkelasTerpilihId) ?? null) : null),
    [subkelas, subkelasTerpilihId],
  );

  const subkelasTersaring = useMemo(() => {
    const kueri = cariSubkelas.trim().toLowerCase();
    if (!kueri) return subkelas;
    return subkelas.filter((sub) => {
      const pjText = sub.pj.map((p) => p.name).join(" ");
      return [sub.name, sub.description ?? "", pjText].join(" ").toLowerCase().includes(kueri);
    });
  }, [cariSubkelas, subkelas]);

  const materiSubkelasAktif = useMemo(
    () => (subkelasAktif ? (materiPerSubkelas.get(subkelasAktif.id) ?? []) : []),
    [materiPerSubkelas, subkelasAktif],
  );

  const hasil = useMemo(() => {
    const kueri = cari.trim().toLowerCase();

    return materiSubkelasAktif.filter((item) => {
      const cocokJenis = jenis === "Semua" || item.jenis === jenis;
      const cocokCari =
        kueri.length === 0 ||
        [item.title, item.uploaderName, item.fileName ?? "", item.linkUrl ?? ""]
          .join(" ")
          .toLowerCase()
          .includes(kueri);

      return cocokJenis && cocokCari;
    });
  }, [cari, jenis, materiSubkelasAktif]);

  const adaFilter = cari.trim().length > 0 || jenis !== "Semua";
  const bolehTambahDiAktif = subkelasAktif
    ? bolehKelolaSubkelas(akses, subkelasAktif.id)
    : subkelasDikelola.length > 0;

  function bukaSubkelas(id: string) {
    setSubkelasTerpilihId(id);
    setCari("");
    setJenis("Semua");
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("subkelas", id);
      window.history.replaceState(null, "", url.pathname + url.search);
    }
  }

  function kembaliKeSemuaSubkelas() {
    setSubkelasTerpilihId(null);
    setCari("");
    setJenis("Semua");
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("subkelas");
      window.history.replaceState(null, "", url.pathname + url.search);
    }
  }

  function reset() {
    setCari("");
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
      {subkelas.length === 0 ? (
        <div className="kelas-kosong">
          <Layers size={22} aria-hidden="true" />
          <h3>Belum ada subkelas di kelas ini</h3>
          <p>
            Materi dikelompokkan per subkelas / mata kuliah agar tidak tercampur.{" "}
            {akses.role === "admin" && !akses.readOnly
              ? "Tambahkan subkelas pertama di halaman Pengaturan kelas, lalu buka kembali tab Materi."
              : "Admin kelas belum menambahkan subkelas / mata kuliah."}
          </p>
          {akses.role === "admin" && !akses.readOnly ? (
            <Link
              className="btn btn--primary btn--sm"
              href={`/classes/${kelasId}/settings#subkelas`}
            >
              Buka Pengaturan kelas
            </Link>
          ) : null}
        </div>
      ) : !subkelasAktif ? (
        /* Tahap 1: Pilihan Folder Subkelas */
        <>
          <div className="kelas-toolbar">
            <div className="kelas-cari">
              <Search size={17} aria-hidden="true" className="kelas-cari__ikon" />
              <label className="sr-only" htmlFor="cari-subkelas-materi">
                Cari subkelas
              </label>
              <input
                id="cari-subkelas-materi"
                type="search"
                className="kelas-cari__input"
                placeholder="Cari subkelas / mata kuliah atau nama PJ…"
                value={cariSubkelas}
                onChange={(e) => setCariSubkelas(e.target.value)}
              />
              {cariSubkelas.length > 0 ? (
                <button
                  type="button"
                  className="kelas-cari__hapus"
                  onClick={() => setCariSubkelas("")}
                  aria-label="Hapus pencarian subkelas"
                >
                  <X size={15} aria-hidden="true" />
                </button>
              ) : null}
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
              <strong>{subkelasTersaring.length}</strong> subkelas ·{" "}
              <strong>{materi.length}</strong> total materi
            </p>
            {cariSubkelas.trim().length > 0 ? (
              <button
                type="button"
                className="kelas-tombol-teks"
                onClick={() => setCariSubkelas("")}
              >
                Reset pencarian
              </button>
            ) : null}
          </div>

          {subkelasTersaring.length > 0 ? (
            <div className="kelas-folder-grid">
              {subkelasTersaring.map((sub) => {
                const daftar = materiPerSubkelas.get(sub.id) ?? [];
                const adaBaru = daftar.some((m) => m.baru);
                const terbaru = daftar[0] ?? null;
                const daftarPj =
                  sub.pj.length > 0 ? sub.pj.map((p) => p.name).join(", ") : "Belum ada PJ";

                return (
                  <button
                    key={sub.id}
                    type="button"
                    className="kelas-folder-kartu"
                    onClick={() => bukaSubkelas(sub.id)}
                  >
                    <span
                      className="kelas-folder-kartu__pita kelas-pita--subkelas"
                      style={gayaWarnaSubkelas(sub.color)}
                      aria-hidden="true"
                    />

                    <div className="kelas-folder-kartu__atas">
                      <span
                        className="kelas-materi-ikon kelas-pita--subkelas"
                        style={gayaWarnaSubkelas(sub.color)}
                        aria-hidden="true"
                      >
                        <FolderOpen size={18} />
                      </span>
                      <span className="kelas-lencana kelas-lencana--netral">
                        {daftar.length} materi
                      </span>
                      {adaBaru ? (
                        <span className="kelas-lencana kelas-lencana--baru">Baru</span>
                      ) : null}
                      <ChevronRight
                        size={17}
                        aria-hidden="true"
                        className="kelas-folder-kartu__panah"
                      />
                    </div>

                    <h3 className="kelas-folder-kartu__judul" title={sub.name}>
                      {sub.name}
                    </h3>

                    {sub.description ? (
                      <p className="kelas-folder-kartu__deskripsi" title={sub.description}>
                        <TeksDenganTautan teks={sub.description} interaktif={false} />
                      </p>
                    ) : null}

                    <div className="kelas-folder-kartu__kaki">
                      <span className="kelas-folder-kartu__pj">
                        <Users size={12} aria-hidden="true" />
                        PJ · {daftarPj}
                      </span>
                      <span className="kelas-folder-kartu__terbaru">
                        {terbaru ? `Terbaru: ${terbaru.title}` : "Belum ada materi"}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="kelas-kosong">
              <Search size={22} aria-hidden="true" />
              <h3>Subkelas tidak ditemukan</h3>
              <p>Coba kata kunci lain untuk menemukan mata kuliah yang dicari.</p>
              <TombolKertas variant="secondary" size="sm" onClick={() => setCariSubkelas("")}>
                Tampilkan semua subkelas
              </TombolKertas>
            </div>
          )}
        </>
      ) : (
        /* Tahap 2: Isi Materi Subkelas Terpilih */
        <>
          <div className="kelas-folder-nav">
            <button type="button" className="kelas-crumb-btn" onClick={kembaliKeSemuaSubkelas}>
              <ArrowLeft size={15} aria-hidden="true" />
              Semua subkelas
            </button>

            {subkelas.length > 1 ? (
              <div
                className="kelas-folder-switcher"
                role="group"
                aria-label="Pindah cepat subkelas"
              >
                {subkelas.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    className={cn(
                      "kelas-filter__chip kelas-filter__chip--padat",
                      sub.id === subkelasAktif.id && "is-active",
                    )}
                    aria-pressed={sub.id === subkelasAktif.id}
                    onClick={() => bukaSubkelas(sub.id)}
                  >
                    <span
                      className="kelas-folder-dot kelas-pita--subkelas"
                      style={gayaWarnaSubkelas(sub.color)}
                      aria-hidden="true"
                    />
                    {sub.name}
                    <span className="kelas-filter__hitung">
                      {materiPerSubkelas.get(sub.id)?.length ?? 0}
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <section className="kelas-folder-banner" aria-label={`Folder ${subkelasAktif.name}`}>
            <span
              className="kelas-folder-banner__pita kelas-pita--subkelas"
              style={gayaWarnaSubkelas(subkelasAktif.color)}
              aria-hidden="true"
            />
            <div className="kelas-folder-banner__isi">
              <div className="kelas-folder-banner__identitas">
                <span
                  className="kelas-materi-ikon kelas-materi-ikon--besar kelas-pita--subkelas"
                  style={gayaWarnaSubkelas(subkelasAktif.color)}
                  aria-hidden="true"
                >
                  <FolderOpen size={20} />
                </span>
                <div className="kelas-folder-banner__teks">
                  <div className="kelas-folder-banner__atas">
                    <h3 className="kelas-folder-banner__judul">{subkelasAktif.name}</h3>
                    <span className="kelas-lencana kelas-lencana--netral">
                      {materiSubkelasAktif.length} materi
                    </span>
                  </div>
                  {subkelasAktif.description ? (
                    <p className="kelas-folder-banner__deskripsi">
                      <TeksDenganTautan teks={subkelasAktif.description} />
                    </p>
                  ) : null}
                  <p className="kelas-folder-banner__meta">
                    <Users size={13} aria-hidden="true" />
                    PJ ·{" "}
                    {subkelasAktif.pj.length > 0
                      ? subkelasAktif.pj.map((p) => p.name).join(", ")
                      : "Belum ada PJ"}
                  </p>
                </div>
              </div>

              {bolehTambahDiAktif ? (
                <TombolKertas variant="primary" size="sm" onClick={() => setTambahTerbuka(true)}>
                  <Plus size={15} aria-hidden="true" />
                  Tambah materi
                </TombolKertas>
              ) : null}
            </div>
          </section>

          <div className="kelas-toolbar">
            <div className="kelas-cari">
              <Search size={17} aria-hidden="true" className="kelas-cari__ikon" />
              <label className="sr-only" htmlFor="cari-materi">
                Cari materi di {subkelasAktif.name}
              </label>
              <input
                id="cari-materi"
                type="search"
                className="kelas-cari__input"
                placeholder={`Cari judul atau pengunggah di ${subkelasAktif.name}…`}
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
          </div>

          <div className="kelas-hasil-baris">
            <p className="kelas-hasil-teks">
              <strong>{hasil.length}</strong> materi di <strong>{subkelasAktif.name}</strong>
              {adaFilter ? " sesuai filter" : ""}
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
                      <span
                        className="kelas-materi-ikon kelas-pita--subkelas"
                        style={gayaWarnaSubkelas(item.color)}
                      >
                        <IkonMateri jenis={item.jenis} size={19} />
                      </span>
                      <span className="kelas-lencana kelas-lencana--netral">
                        {labelJenisMateri[item.jenis]}
                      </span>
                      {item.baru ? (
                        <span className="kelas-lencana kelas-lencana--baru">Baru</span>
                      ) : null}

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
                      {item.fotoUrl ? (
                        <p className="kelas-materi-kartu__ringkasan">
                          {`Foto lampiran${item.fileName ? ` · ${item.fileName}` : ""}${
                            item.fileSize ? ` (${formatUkuranBerkas(item.fileSize)})` : ""
                          }`}
                        </p>
                      ) : item.linkUrl ? (
                        <div className="kelas-materi-kartu__ringkasan">
                          <ChipTautan url={item.linkUrl} />
                        </div>
                      ) : (
                        <p className="kelas-materi-kartu__ringkasan">Tautan materi kelas</p>
                      )}
                    </Link>

                    <div className="kelas-materi-kartu__kaki">
                      <span>{item.uploaderName}</span>
                      <span>{item.tanggal}</span>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : materiSubkelasAktif.length === 0 ? (
            <div className="kelas-kosong">
              <Link2 size={22} aria-hidden="true" />
              <h3>Belum ada materi di {subkelasAktif.name}</h3>
              <p>
                {bolehTambahDiAktif
                  ? "Tambahkan tautan (PDF, slide, video, Google Drive, Figma) atau unggah foto catatan papan tulis."
                  : "PJ atau admin kelas belum mengunggah materi untuk subkelas ini."}
              </p>
              {bolehTambahDiAktif ? (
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
              <p>Ubah kata kunci atau jenis materi di {subkelasAktif.name}.</p>
              <TombolKertas variant="secondary" size="sm" onClick={reset}>
                Hapus filter
              </TombolKertas>
            </div>
          )}
        </>
      )}

      <Dialog
        terbuka={tambahTerbuka}
        saatTutup={() => setTambahTerbuka(false)}
        judul={subkelasAktif ? `Tambah materi · ${subkelasAktif.name}` : "Tambah materi baru"}
      >
        {tambahTerbuka ? (
          <FormTambahMateri
            subkelasDikelola={subkelasDikelola}
            subkelasAwal={
              subkelasAktif && subkelasDikelola.some((item) => item.id === subkelasAktif.id)
                ? subkelasAktif.id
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

const pilihanRasioMateri: PilihanRasio[] = [
  { label: "4:3", nilai: 4 / 3 },
  { label: "16:9", nilai: 16 / 9 },
  { label: "1:1", nilai: 1 },
  { label: "3:4", nilai: 3 / 4 },
];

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
  const inputFotoRef = useRef<HTMLInputElement>(null);
  const pratinjauUrlRef = useRef<string | null>(null);

  const [mode, setMode] = useState<"tautan" | "foto">("tautan");
  const [subclassId, setSubclassId] = useState(subkelasAwal);
  const [title, setTitle] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [berkasCrop, setBerkasCrop] = useState<File | null>(null);
  const [berkasMentah, setBerkasMentah] = useState<File | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [pratinjauUrl, setPratinjauUrl] = useState<string | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [salahJudul, setSalahJudul] = useState<string | null>(null);
  const [salahTautan, setSalahTautan] = useState<string | null>(null);
  const [salahFile, setSalahFile] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (pratinjauUrlRef.current) {
        URL.revokeObjectURL(pratinjauUrlRef.current);
        pratinjauUrlRef.current = null;
      }
    };
  }, []);

  const judulRapi = title.trim();
  const tautanRapi = linkUrl.trim();
  const bolehSimpan =
    Boolean(subclassId) &&
    judulRapi.length >= 1 &&
    judulRapi.length <= 150 &&
    (mode === "tautan" ? tautanRapi.length > 0 : file !== null && !salahFile);

  function pilihBerkas(berkas: File | null) {
    setSalahFile(null);
    if (!berkas) return;

    if (berkas.size === 0) {
      setSalahFile("Foto tidak boleh kosong.");
      return;
    }
    if (berkas.size > 15 * 1024 * 1024) {
      setSalahFile("Ukuran foto mentah terlalu besar (maksimal 15 MB sebelum dipotong).");
      return;
    }
    if (!(ALLOWED_PHOTO_TYPES as readonly string[]).includes(berkas.type)) {
      setSalahFile(
        "Hanya foto JPG, PNG, WEBP, atau GIF. Video dan berkas lain kirim sebagai tautan.",
      );
      return;
    }

    setBerkasMentah(berkas);
    setBerkasCrop(berkas);
  }

  function selesaiCrop(berkasHasil: File) {
    if (berkasHasil.size > MAX_PHOTO_SIZE) {
      setSalahFile("Hasil potongan masih melebihi 5 MB. Coba pilih foto lain.");
      setBerkasCrop(null);
      return;
    }

    if (pratinjauUrlRef.current) {
      URL.revokeObjectURL(pratinjauUrlRef.current);
    }
    const urlBaru = URL.createObjectURL(berkasHasil);
    pratinjauUrlRef.current = urlBaru;
    setPratinjauUrl(urlBaru);
    setFile(berkasHasil);
    setBerkasCrop(null);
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

  if (berkasCrop) {
    return (
      <EditorFoto
        key={`${berkasCrop.name}-${berkasCrop.size}-${berkasCrop.lastModified}`}
        berkas={berkasCrop}
        rasio={4 / 3}
        pilihanRasio={pilihanRasioMateri}
        lebarOutput={1600}
        judul="Potong foto materi"
        saatSelesai={selesaiCrop}
        saatBatal={() => setBerkasCrop(null)}
      />
    );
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
            ref={inputFotoRef}
            id="materi-foto"
            type="file"
            className="sr-only"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={(e) => {
              pilihBerkas(e.target.files?.[0] ?? null);
              e.target.value = "";
            }}
          />

          <div className="editor-foto-pratinjau">
            {pratinjauUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- pratinjau blob hasil crop lokal
              <img
                src={pratinjauUrl}
                alt="Pratinjau foto materi"
                className="editor-foto-pratinjau__gambar"
              />
            ) : null}

            <div className="editor-foto-pratinjau__aksi">
              <TombolKertas
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => inputFotoRef.current?.click()}
              >
                <Upload size={14} strokeWidth={2.2} aria-hidden="true" />
                {file ? "Ganti foto" : "Pilih foto"}
              </TombolKertas>

              {berkasMentah ? (
                <TombolKertas
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setBerkasCrop(berkasMentah)}
                >
                  <Crop size={13} strokeWidth={2.2} aria-hidden="true" />
                  Potong ulang
                </TombolKertas>
              ) : null}
            </div>
          </div>

          {salahFile ? (
            <FieldError>{salahFile}</FieldError>
          ) : (
            <FieldHint>
              {file
                ? `${file.name} (${formatUkuranBerkas(file.size)})`
                : "JPG, PNG, WEBP, atau GIF · maks 5 MB. Foto akan melewati editor potong (4:3, 16:9, 1:1, atau 3:4)."}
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
