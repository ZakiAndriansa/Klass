"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ChevronRight, Globe, KeyRound, Search, X } from "lucide-react";

import { Dialog } from "@/components/shared/dialog";
import { TombolAjukanKelas } from "@/components/features/meja/aksi-meja";
import { Field, FieldError, FieldHint, FieldInput, FieldLabel } from "@/components/shared/form";
import { ToastRegion, useToast } from "@/components/shared/toast";
import { TombolKertas } from "@/components/shared/tombol-kertas";
import { api, ApiError } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import type { ListedClassDto } from "@/types/api/class";
import type { MembershipDto } from "@/types/api/class-member";

import { pesanField, warnaDariId } from "./bantuan";
import { KartuKelas } from "./kartu-kelas";
import type { KelasSayaItem } from "./tipe";

type FilterSaya = "Semua" | "Aktif" | "Diarsipkan" | "Admin kelas";
const semuaFilterSaya: FilterSaya[] = ["Semua", "Aktif", "Diarsipkan", "Admin kelas"];

/**
 * Daftar kelas yang diikuti pengguna, lengkap dengan:
 * - pencarian dan filter status/peran kelas saya;
 * - dialog gabung kelas privat lewat kode undangan (`POST /api/v1/classes/join`);
 * - katalog kelas terdaftar yang bisa dicari (`GET /api/v1/listed-classes?q=`)
 *   dan dimasuki langsung (`POST /api/v1/classes/{classId}/join`).
 */
export function DaftarKelas({
  kelas,
  kelasTerdaftarAwal,
  totalTerdaftarAwal,
}: {
  kelas: KelasSayaItem[];
  kelasTerdaftarAwal: ListedClassDto[];
  totalTerdaftarAwal: number;
}) {
  const router = useRouter();
  const { daftar: daftarToast, tampilkan, tutup } = useToast();

  const [tab, setTab] = useState<"saya" | "jelajah">("saya");
  const [cari, setCari] = useState("");
  const [filter, setFilter] = useState<FilterSaya>("Semua");
  const [dialogKodeTerbuka, setDialogKodeTerbuka] = useState(false);

  // State pencarian kelas terdaftar (`GET /api/v1/listed-classes?q=`)
  const [kueriTerdaftar, setKueriTerdaftar] = useState("");
  const [kelasTerdaftar, setKelasTerdaftar] = useState<ListedClassDto[]>(kelasTerdaftarAwal);
  const [totalTerdaftar, setTotalTerdaftar] = useState(totalTerdaftarAwal);
  const [sedangMencariTerdaftar, setSedangMencariTerdaftar] = useState(false);
  const [galatTerdaftar, setGalatTerdaftar] = useState<string | null>(null);
  const [gabungId, setGabungId] = useState<string | null>(null);

  const idKelasSaya = useMemo(() => new Set(kelas.map((item) => item.id)), [kelas]);

  const hasilSaya = useMemo(() => {
    const kueri = cari.trim().toLowerCase();

    return kelas.filter((item) => {
      const cocokFilter =
        filter === "Semua" ||
        (filter === "Aktif" && item.status === "active") ||
        (filter === "Diarsipkan" && item.status === "archived") ||
        (filter === "Admin kelas" && item.role === "admin");

      const cocokCari = kueri.length === 0 || item.name.toLowerCase().includes(kueri);
      return cocokFilter && cocokCari;
    });
  }, [cari, filter, kelas]);

  const adaFilterSaya = cari.trim().length > 0 || filter !== "Semua";

  function resetFilterSaya() {
    setCari("");
    setFilter("Semua");
  }

  async function cariKelasTerdaftar(nilaiKueri: string) {
    setSedangMencariTerdaftar(true);
    setGalatTerdaftar(null);

    try {
      const qs = new URLSearchParams({ limit: "30" });
      if (nilaiKueri.trim()) qs.set("q", nilaiKueri.trim());

      const { data, meta } = await api<ListedClassDto[]>(`/listed-classes?${qs.toString()}`);
      setKelasTerdaftar(data);
      setTotalTerdaftar(meta?.total ?? data.length);
    } catch (kesalahan) {
      if (kesalahan instanceof ApiError) {
        setGalatTerdaftar(kesalahan.message);
      } else {
        setGalatTerdaftar("Gagal memuat daftar kelas terdaftar.");
      }
    } finally {
      setSedangMencariTerdaftar(false);
    }
  }

  async function gabungKelasTerdaftar(item: ListedClassDto) {
    setGabungId(item.id);

    try {
      await api<MembershipDto>(`/classes/${item.id}/join`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      tampilkan(`Berhasil bergabung ke "${item.name}".`, "sukses");
      router.push(`/classes/${item.id}`);
      router.refresh();
    } catch (kesalahan) {
      if (kesalahan instanceof ApiError) {
        tampilkan(kesalahan.message, "error");
      } else {
        tampilkan("Tidak bisa menghubungi server. Coba lagi.", "error");
      }
    } finally {
      setGabungId(null);
    }
  }

  return (
    <section className="kelas-daftar" aria-labelledby="judul-daftar-kelas">
      <div className="kelas-daftar__atas-aksi">
        <div className="papan__tablist" role="group" aria-label="Tampilan daftar kelas">
          <button
            type="button"
            className={cn("papan__tab", tab === "saya" && "is-active")}
            aria-pressed={tab === "saya"}
            onClick={() => setTab("saya")}
          >
            Kelas saya
            <span className="papan__tab-hitung">{kelas.length}</span>
          </button>
          <button
            type="button"
            className={cn("papan__tab", tab === "jelajah" && "is-active")}
            aria-pressed={tab === "jelajah"}
            onClick={() => setTab("jelajah")}
          >
            <Globe size={15} aria-hidden="true" />
            Kelas terdaftar
            <span className="papan__tab-hitung">{totalTerdaftar}</span>
          </button>
        </div>

        <div className="kelas-aksi-baris">
          <TombolAjukanKelas variant="secondary" label="Ajukan kelas" />
          <TombolKertas variant="primary" size="sm" onClick={() => setDialogKodeTerbuka(true)}>
            <KeyRound size={15} aria-hidden="true" />
            Gabung pakai kode
          </TombolKertas>
        </div>
      </div>

      {tab === "saya" ? (
        <>
          <div className="kelas-daftar__kepala">
            <h2 id="judul-daftar-kelas" className="kelas-seksi-judul">
              Kelas yang kamu ikuti
              <span className="kelas-jumlah-hasil">{hasilSaya.length}</span>
            </h2>
            <p className="kelas-seksi-desc">
              Pilih kelas untuk membuka ringkasan, jadwal, materi, progress, dan anggota.
            </p>
          </div>

          <div className="kelas-toolbar">
            <div className="kelas-cari">
              <Search size={17} aria-hidden="true" className="kelas-cari__ikon" />
              <label className="sr-only" htmlFor="cari-kelas">
                Cari kelas
              </label>
              <input
                id="cari-kelas"
                type="search"
                className="kelas-cari__input"
                placeholder="Cari nama kelas…"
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

            <div className="kelas-filter" role="group" aria-label="Filter status kelas">
              {semuaFilterSaya.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={cn("kelas-filter__chip", filter === item && "is-active")}
                  aria-pressed={filter === item}
                  onClick={() => setFilter(item)}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          {hasilSaya.length > 0 ? (
            <div className="kelas-grid-kartu">
              {hasilSaya.map((item) => (
                <KartuKelas key={item.id} kelas={item} />
              ))}
            </div>
          ) : kelas.length === 0 ? (
            <div className="kelas-kosong">
              <span className="kelas-kosong__ikon" aria-hidden="true">
                <KeyRound size={22} />
              </span>
              <h3>Kamu belum bergabung ke kelas mana pun</h3>
              <p>
                Masukkan kode undangan dari admin/PJ kelas, atau jelajahi kelas terdaftar yang bisa
                dimasuki langsung.
              </p>
              <div className="kelas-aksi-baris">
                <TombolKertas
                  variant="primary"
                  size="sm"
                  onClick={() => setDialogKodeTerbuka(true)}
                >
                  Gabung pakai kode
                </TombolKertas>
                <TombolKertas variant="secondary" size="sm" onClick={() => setTab("jelajah")}>
                  Jelajahi kelas terdaftar
                </TombolKertas>
              </div>
            </div>
          ) : (
            <div className="kelas-kosong">
              <span className="kelas-kosong__ikon" aria-hidden="true">
                <Search size={22} />
              </span>
              <h3>Tidak ada kelas yang cocok</h3>
              <p>Coba kata kunci lain atau hapus filter yang sedang aktif.</p>
              {adaFilterSaya ? (
                <TombolKertas variant="secondary" size="sm" onClick={resetFilterSaya}>
                  Hapus filter
                </TombolKertas>
              ) : null}
            </div>
          )}
        </>
      ) : (
        <>
          <div className="kelas-daftar__kepala">
            <h2 id="judul-daftar-kelas" className="kelas-seksi-judul">
              Kelas terdaftar
              <span className="kelas-jumlah-hasil">{totalTerdaftar}</span>
            </h2>
            <p className="kelas-seksi-desc">
              Kelas aktif yang terbuka untuk dicari. Kamu bisa langsung bergabung tanpa kode
              undangan.
            </p>
          </div>

          <form
            className="kelas-toolbar"
            onSubmit={(e) => {
              e.preventDefault();
              void cariKelasTerdaftar(kueriTerdaftar);
            }}
          >
            <div className="kelas-cari">
              <Search size={17} aria-hidden="true" className="kelas-cari__ikon" />
              <label className="sr-only" htmlFor="cari-kelas-terdaftar">
                Cari kelas terdaftar
              </label>
              <input
                id="cari-kelas-terdaftar"
                type="search"
                className="kelas-cari__input"
                placeholder="Cari nama kelas terdaftar…"
                maxLength={50}
                value={kueriTerdaftar}
                onChange={(e) => setKueriTerdaftar(e.target.value)}
              />
              {kueriTerdaftar.length > 0 ? (
                <button
                  type="button"
                  className="kelas-cari__hapus"
                  onClick={() => {
                    setKueriTerdaftar("");
                    void cariKelasTerdaftar("");
                  }}
                  aria-label="Hapus pencarian"
                >
                  <X size={15} aria-hidden="true" />
                </button>
              ) : null}
            </div>

            <TombolKertas
              type="submit"
              variant="secondary"
              size="sm"
              sedangMemproses={sedangMencariTerdaftar}
            >
              Cari
            </TombolKertas>
          </form>

          {galatTerdaftar ? <FieldError>{galatTerdaftar}</FieldError> : null}

          {kelasTerdaftar.length > 0 ? (
            <div className="kelas-grid-kartu">
              {kelasTerdaftar.map((item) => {
                const sudahGabung = idKelasSaya.has(item.id);
                const warna = warnaDariId(item.id);

                return (
                  <article
                    key={item.id}
                    className={`kelas-kartu kelas-kartu--terdaftar kelas-aksen--${warna}`}
                  >
                    <span className="kelas-kartu__pita" aria-hidden="true" />

                    <div className="kelas-kartu__atas">
                      <span className="kelas-kartu__jenis">
                        <Globe size={15} aria-hidden="true" />
                        Kelas terdaftar
                      </span>
                      {sudahGabung ? (
                        <span className="kelas-lencana kelas-lencana--kuning">Sudah bergabung</span>
                      ) : null}
                    </div>

                    <h3 className="kelas-kartu__judul">{item.name}</h3>
                    <p className="kelas-kartu__deskripsi">
                      {sudahGabung
                        ? "Kamu sudah tercatat sebagai anggota di kelas ini."
                        : "Kelas publik terbuka. Klik gabung untuk mulai melihat jadwal, materi, dan tugas."}
                    </p>

                    <div className="kelas-kartu__kaki">
                      {sudahGabung ? (
                        <Link href={`/classes/${item.id}`} className="kelas-kartu__buka">
                          Buka kelas
                          <ChevronRight size={15} aria-hidden="true" />
                        </Link>
                      ) : (
                        <TombolKertas
                          variant="primary"
                          size="sm"
                          sedangMemproses={gabungId === item.id}
                          onClick={() => void gabungKelasTerdaftar(item)}
                        >
                          Gabung kelas
                        </TombolKertas>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="kelas-kosong">
              <span className="kelas-kosong__ikon" aria-hidden="true">
                <Globe size={22} />
              </span>
              <h3>Belum ada kelas terdaftar yang cocok</h3>
              <p>
                Coba kata kunci lain, atau gabung kelas privat memakai kode undangan dari admin
                kelasmu.
              </p>
              <TombolKertas variant="primary" size="sm" onClick={() => setDialogKodeTerbuka(true)}>
                Gabung pakai kode
              </TombolKertas>
            </div>
          )}
        </>
      )}

      <Dialog
        terbuka={dialogKodeTerbuka}
        saatTutup={() => setDialogKodeTerbuka(false)}
        judul="Gabung kelas dengan kode undangan"
      >
        {dialogKodeTerbuka ? (
          <FormGabungKode
            saatBerhasil={(classId) => {
              setDialogKodeTerbuka(false);
              tampilkan("Berhasil bergabung ke kelas.", "sukses");
              router.push(`/classes/${classId}`);
              router.refresh();
            }}
            saatBatal={() => setDialogKodeTerbuka(false)}
          />
        ) : null}
      </Dialog>

      <ToastRegion daftar={daftarToast} saatTutup={tutup} />
    </section>
  );
}

function FormGabungKode({
  saatBerhasil,
  saatBatal,
}: {
  saatBerhasil: (classId: string) => void;
  saatBatal: () => void;
}) {
  const [kode, setKode] = useState("");
  const [mengirim, setMengirim] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [salahKode, setSalahKode] = useState<string | null>(null);

  const kodeRapi = kode.trim();
  const bolehKirim = kodeRapi.length >= 4 && kodeRapi.length <= 32;

  async function kirim(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!bolehKirim) return;

    setMengirim(true);
    setGalat(null);
    setSalahKode(null);

    try {
      const { data } = await api<MembershipDto>("/classes/join", {
        method: "POST",
        body: JSON.stringify({ inviteCode: kodeRapi }),
      });
      saatBerhasil(data.classId);
    } catch (kesalahan) {
      if (kesalahan instanceof ApiError) {
        const pesanKode = pesanField(kesalahan.details, "inviteCode");
        if (pesanKode) {
          setSalahKode(pesanKode);
        } else {
          setGalat(kesalahan.message);
        }
      } else {
        setGalat("Tidak bisa menghubungi server. Coba lagi.");
      }
    } finally {
      setMengirim(false);
    }
  }

  return (
    <form className="kelas-dialog-form" onSubmit={kirim}>
      <Field salah={Boolean(salahKode)}>
        <FieldLabel htmlFor="kode-undangan-kelas">Kode undangan</FieldLabel>
        <FieldInput
          id="kode-undangan-kelas"
          value={kode}
          maxLength={32}
          placeholder="Contoh: ABCD-2345"
          autoFocus
          onChange={(e) => setKode(e.target.value)}
        />
        {salahKode ? (
          <FieldError>{salahKode}</FieldError>
        ) : (
          <FieldHint>
            Minta kode undangan dari admin atau PJ kelas. Huruf besar maupun kecil tetap diterima.
          </FieldHint>
        )}
      </Field>

      {galat ? <FieldError>{galat}</FieldError> : null}

      <div className="modal__footer kelas-dialog-form__aksi">
        <TombolKertas variant="secondary" size="sm" onClick={saatBatal}>
          Batal
        </TombolKertas>
        <TombolKertas
          type="submit"
          variant="primary"
          size="sm"
          sedangMemproses={mengirim}
          disabled={!bolehKirim}
        >
          Gabung kelas
        </TombolKertas>
      </div>
    </form>
  );
}
