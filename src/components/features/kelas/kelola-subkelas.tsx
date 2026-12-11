"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Layers, Pencil, Plus, Shuffle, Trash2 } from "lucide-react";

import { Dialog } from "@/components/shared/dialog";
import { TeksDenganTautan } from "@/components/shared/tautan-ringkas";
import {
  Checkbox,
  Field,
  FieldError,
  FieldHint,
  FieldInput,
  FieldLabel,
  FieldTextarea,
} from "@/components/shared/form";
import { ToastRegion, useToast } from "@/components/shared/toast";
import { TombolKertas } from "@/components/shared/tombol-kertas";
import { api, ApiError } from "@/lib/api-client";
import { hakKelas, type AksesKelas } from "@/lib/akses-kelas";
import { cn } from "@/lib/utils";
import type { SubclassDto } from "@/types/api/subclass";

import { gayaWarnaSubkelas, PALET_WARNA_SUBKELAS, pesanField } from "./bantuan";
import type { AnggotaItem, SubkelasItem } from "./tipe";

/**
 * Seksi subkelas / mata kuliah di beranda kelas.
 *
 * Semua anggota bisa melihat daftar subkelas, PJ, dan ringkasan isinya.
 * Khusus admin kelas aktif (`hakKelas(akses).bolehAturKelas`), tersedia aksi
 * tambah (`POST /classes/{id}/subclasses`), ubah (`PATCH /subclasses/{id}`),
 * dan hapus (`DELETE /subclasses/{id}`).
 */
export function KelolaSubkelas({
  classId,
  subkelas,
  anggota,
  akses,
  className = "kelas-span-12",
  modeKelola = true,
  id,
}: {
  classId: string;
  subkelas: SubkelasItem[];
  anggota: AnggotaItem[];
  akses: AksesKelas;
  className?: string;
  modeKelola?: boolean;
  id?: string;
}) {
  const router = useRouter();
  const hak = hakKelas(akses);
  const bolehUbah = modeKelola && hak.bolehAturKelas;
  const { daftar, tampilkan, tutup } = useToast();

  const [tambahTerbuka, setTambahTerbuka] = useState(false);
  const [ubahTarget, setUbahTarget] = useState<SubkelasItem | null>(null);
  const [hapusTarget, setHapusTarget] = useState<SubkelasItem | null>(null);
  const [menghapus, setMenghapus] = useState(false);
  const [galatHapus, setGalatHapus] = useState<string | null>(null);

  async function hapusSubkelas() {
    if (!hapusTarget) return;
    setMenghapus(true);
    setGalatHapus(null);
    try {
      await api<null>(`/subclasses/${hapusTarget.id}`, { method: "DELETE" });
      const nama = hapusTarget.name;
      setHapusTarget(null);
      router.refresh();
      tampilkan(`Subkelas "${nama}" dihapus.`, "sukses");
    } catch (kesalahan) {
      setGalatHapus(
        kesalahan instanceof ApiError ? kesalahan.message : "Gagal menghapus subkelas.",
      );
    } finally {
      setMenghapus(false);
    }
  }

  return (
    <>
      <section id={id} className={cn("kelas-panel", className)} aria-labelledby="judul-subkelas">
        <div className="kelas-panel__kepala">
          <h2 id="judul-subkelas" className="kelas-panel__judul">
            <Layers size={18} aria-hidden="true" />
            Subkelas / Mata kuliah
          </h2>
          <div className="kelas-panel__kanan">
            <span className="kelas-panel__catatan">{subkelas.length} bagian kelas</span>
            {bolehUbah ? (
              <TombolKertas variant="primary" size="sm" onClick={() => setTambahTerbuka(true)}>
                <Plus size={14} aria-hidden="true" />
                Tambah mata kuliah
              </TombolKertas>
            ) : !modeKelola && hak.bolehAturKelas ? (
              <Link className="kelas-tautan-kecil" href={`/classes/${classId}/settings#subkelas`}>
                Kelola di Pengaturan
              </Link>
            ) : null}
          </div>
        </div>

        {subkelas.length > 0 ? (
          <div className="kelas-mapel-grid">
            {subkelas.map((item) => {
              const daftarPj =
                item.pj.length > 0 ? item.pj.map((p) => p.name).join(", ") : "Belum ada PJ";

              return (
                <article key={item.id} className="kelas-mapel kelas-mapel--kartu">
                  <span
                    className="kelas-mapel__pita kelas-pita--subkelas"
                    style={gayaWarnaSubkelas(item.color)}
                    aria-hidden="true"
                  />

                  <div className="kelas-mapel__kepala">
                    <Link
                      className="kelas-mapel__nama-tautan"
                      href={`/classes/${classId}/materials?subkelas=${item.id}`}
                      title={item.name}
                    >
                      <span className="kelas-mapel__nama">{item.name}</span>
                    </Link>
                  </div>

                  <div className="kelas-mapel__badan">
                    {item.description ? (
                      <p className="kelas-mapel__deskripsi" title={item.description}>
                        <TeksDenganTautan teks={item.description} />
                      </p>
                    ) : null}

                    <span className="kelas-mapel__pj" title={`PJ · ${daftarPj}`}>
                      PJ · {daftarPj}
                    </span>
                  </div>

                  <div className="kelas-mapel__kaki">
                    <span className="kelas-mapel__meta">
                      {item.jumlahMateri} materi · {item.jumlahJadwal} jadwal · {item.jumlahTugas}{" "}
                      tugas
                    </span>

                    {bolehUbah ? (
                      <div className="kelas-mapel__aksi">
                        <button
                          type="button"
                          className="kelas-ikon-tombol"
                          aria-label={`Ubah subkelas ${item.name}`}
                          title="Ubah subkelas"
                          onClick={() => setUbahTarget(item)}
                        >
                          <Pencil size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="kelas-ikon-tombol kelas-ikon-tombol--bahaya"
                          aria-label={`Hapus subkelas ${item.name}`}
                          title="Hapus subkelas"
                          onClick={() => {
                            setGalatHapus(null);
                            setHapusTarget(item);
                          }}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="kelas-kosong kelas-kosong--kecil">
            <Layers size={20} aria-hidden="true" />
            <p>
              Belum ada subkelas di kelas ini.{" "}
              {bolehUbah
                ? "Tambahkan mata kuliah / subkelas untuk mulai mengisi materi, jadwal, dan tugas."
                : hak.bolehAturKelas
                  ? "Buka tab Pengaturan untuk menambahkan mata kuliah / subkelas pertama."
                  : "Admin kelas belum menambahkan subkelas."}
            </p>
          </div>
        )}
      </section>

      <Dialog
        terbuka={tambahTerbuka}
        saatTutup={() => setTambahTerbuka(false)}
        judul="Tambah subkelas baru"
      >
        {tambahTerbuka ? (
          <FormSubkelas
            mode="buat"
            classId={classId}
            subkelasLain={subkelas}
            anggota={anggota}
            saatSelesai={(pesan) => {
              setTambahTerbuka(false);
              tampilkan(pesan, "sukses");
            }}
            saatBatal={() => setTambahTerbuka(false)}
          />
        ) : null}
      </Dialog>

      <Dialog
        terbuka={Boolean(ubahTarget)}
        saatTutup={() => setUbahTarget(null)}
        judul="Ubah subkelas"
      >
        {ubahTarget ? (
          <FormSubkelas
            mode="ubah"
            classId={classId}
            awal={ubahTarget}
            subkelasLain={subkelas.filter((s) => s.id !== ubahTarget.id)}
            anggota={anggota}
            saatSelesai={(pesan) => {
              setUbahTarget(null);
              tampilkan(pesan, "sukses");
            }}
            saatBatal={() => setUbahTarget(null)}
          />
        ) : null}
      </Dialog>

      <Dialog
        terbuka={Boolean(hapusTarget)}
        saatTutup={() => setHapusTarget(null)}
        judul="Hapus subkelas?"
      >
        {hapusTarget ? (
          <div className="kelas-dialog-form">
            <p className="kelas-dialog-teks">
              Subkelas <strong>{hapusTarget.name}</strong> beserta seluruh materi, jadwal, dan tugas
              di dalamnya akan dihapus permanen.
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
                onClick={() => void hapusSubkelas()}
              >
                Hapus subkelas
              </TombolKertas>
            </div>
          </div>
        ) : null}
      </Dialog>

      <ToastRegion daftar={daftar} saatTutup={tutup} />
    </>
  );
}

function FormSubkelas({
  mode,
  classId,
  awal,
  subkelasLain,
  anggota,
  saatSelesai,
  saatBatal,
}: {
  mode: "buat" | "ubah";
  classId: string;
  awal?: SubkelasItem;
  subkelasLain: SubkelasItem[];
  anggota: AnggotaItem[];
  saatSelesai: (pesan: string) => void;
  saatBatal: () => void;
}) {
  const router = useRouter();

  const pemakaiWarna = new Map<string, string>();
  for (const sub of subkelasLain) {
    pemakaiWarna.set(sub.color.toUpperCase(), sub.name);
  }

  const daftarPilihanWarna: string[] = awal?.color
    ? PALET_WARNA_SUBKELAS.includes(awal.color.toUpperCase())
      ? [...PALET_WARNA_SUBKELAS]
      : [awal.color.toUpperCase(), ...PALET_WARNA_SUBKELAS]
    : [...PALET_WARNA_SUBKELAS];

  const warnaTersedia = daftarPilihanWarna.filter((hex) => !pemakaiWarna.has(hex));

  const [name, setName] = useState(awal?.name ?? "");
  const [description, setDescription] = useState(awal?.description ?? "");
  const [color, setColor] = useState(
    awal?.color.toUpperCase() ?? warnaTersedia[0] ?? PALET_WARNA_SUBKELAS[0],
  );
  const [pjTerpilih, setPjTerpilih] = useState<string[]>([]);
  const [menyimpan, setMenyimpan] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [salahNama, setSalahNama] = useState<string | null>(null);
  const [salahDeskripsi, setSalahDeskripsi] = useState<string | null>(null);
  const [salahWarna, setSalahWarna] = useState<string | null>(null);
  const [salahPj, setSalahPj] = useState<string | null>(null);

  const namaRapi = name.trim();
  const deskripsiRapi = description.trim();
  const warnaDipakaiLain = pemakaiWarna.has(color.toUpperCase());
  const bolehSimpan =
    namaRapi.length >= 1 &&
    namaRapi.length <= 150 &&
    deskripsiRapi.length <= 125 &&
    !warnaDipakaiLain;

  function acakWarnaTersedia() {
    const kandidat = warnaTersedia.filter((hex) => hex !== color);
    const kolam = kandidat.length > 0 ? kandidat : warnaTersedia;
    if (kolam.length === 0) return;
    const pilihan = kolam[Math.floor(Math.random() * kolam.length)];
    if (pilihan) {
      setColor(pilihan);
      if (salahWarna) setSalahWarna(null);
    }
  }

  function togglePj(userId: string) {
    setPjTerpilih((lama) => {
      if (lama.includes(userId)) return lama.filter((id) => id !== userId);
      if (lama.length >= 2) return lama;
      return [...lama, userId];
    });
  }

  async function simpan(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!bolehSimpan) return;

    setMenyimpan(true);
    setGalat(null);
    setSalahNama(null);
    setSalahDeskripsi(null);
    setSalahWarna(null);
    setSalahPj(null);

    try {
      if (mode === "buat") {
        const { data } = await api<SubclassDto>(`/classes/${classId}/subclasses`, {
          method: "POST",
          body: JSON.stringify({
            name: namaRapi,
            description: deskripsiRapi === "" ? null : deskripsiRapi,
            color,
            pjUserIds: pjTerpilih,
          }),
        });
        router.refresh();
        saatSelesai(`Subkelas "${data.name}" ditambahkan.`);
      } else if (awal) {
        const { data } = await api<SubclassDto>(`/subclasses/${awal.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            name: namaRapi,
            description: deskripsiRapi === "" ? null : deskripsiRapi,
            color,
          }),
        });
        router.refresh();
        saatSelesai(`Subkelas "${data.name}" diperbarui.`);
      }
    } catch (kesalahan) {
      if (kesalahan instanceof ApiError) {
        const pNama = pesanField(kesalahan.details, "name");
        const pDesk = pesanField(kesalahan.details, "description");
        const pWarna = pesanField(kesalahan.details, "color");
        const pPj = pesanField(kesalahan.details, "pjUserIds");
        if (pNama) setSalahNama(pNama);
        if (pDesk) setSalahDeskripsi(pDesk);
        if (pWarna) setSalahWarna(pWarna);
        if (pPj) setSalahPj(pPj);
        if (!pNama && !pDesk && !pWarna && !pPj) setGalat(kesalahan.message);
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
        <FieldLabel htmlFor="subkelas-nama">Nama subkelas / mata kuliah</FieldLabel>
        <FieldInput
          id="subkelas-nama"
          value={name}
          maxLength={150}
          placeholder="Contoh: Basis Data"
          autoFocus
          onChange={(e) => setName(e.target.value)}
        />
        {salahNama ? (
          <FieldError>{salahNama}</FieldError>
        ) : (
          <FieldHint>Maksimal 150 karakter.</FieldHint>
        )}
      </Field>

      <Field salah={Boolean(salahWarna || warnaDipakaiLain)}>
        <div className="kelas-warna-kepala">
          <FieldLabel id="subkelas-warna-label">Warna penanda subkelas</FieldLabel>
          <button
            type="button"
            className="kelas-warna-acak"
            disabled={warnaTersedia.length <= 1}
            onClick={acakWarnaTersedia}
          >
            <Shuffle size={12} aria-hidden="true" />
            Acak warna
          </button>
        </div>

        <div className="kelas-warna-grid" role="radiogroup" aria-labelledby="subkelas-warna-label">
          {daftarPilihanWarna.map((hex) => {
            const dipakaiOleh = pemakaiWarna.get(hex);
            const terpilih = color.toUpperCase() === hex;

            return (
              <button
                key={hex}
                type="button"
                role="radio"
                aria-checked={terpilih}
                disabled={Boolean(dipakaiOleh)}
                className={cn(
                  "kelas-warna-swatch",
                  terpilih && "is-active",
                  Boolean(dipakaiOleh) && "is-terpakai",
                )}
                style={gayaWarnaSubkelas(hex)}
                title={dipakaiOleh ? `Sudah dipakai oleh ${dipakaiOleh}` : `Pilih warna ${hex}`}
                aria-label={
                  dipakaiOleh
                    ? `Warna ${hex}, sudah dipakai oleh ${dipakaiOleh}`
                    : `Pilih warna ${hex}`
                }
                onClick={() => {
                  setColor(hex);
                  if (salahWarna) setSalahWarna(null);
                }}
              >
                {terpilih ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : null}
              </button>
            );
          })}
        </div>

        {salahWarna ? (
          <FieldError>{salahWarna}</FieldError>
        ) : warnaDipakaiLain ? (
          <FieldError>
            Warna ini sudah dipakai subkelas lain. Pilih warna yang masih tersedia.
          </FieldError>
        ) : (
          <FieldHint>
            Terpilih <strong>{color}</strong> · {warnaTersedia.length} dari{" "}
            {daftarPilihanWarna.length} warna masih tersedia. Warna bertanda silang sudah dipakai
            subkelas lain.
          </FieldHint>
        )}
      </Field>

      <Field salah={Boolean(salahDeskripsi)}>
        <FieldLabel htmlFor="subkelas-deskripsi">Deskripsi singkat (opsional)</FieldLabel>
        <FieldTextarea
          id="subkelas-deskripsi"
          rows={2}
          maxLength={125}
          placeholder="Catatan singkat ruang lingkup atau dosen pengampu…"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        {salahDeskripsi ? (
          <FieldError>{salahDeskripsi}</FieldError>
        ) : (
          <FieldHint>{deskripsiRapi.length}/125 karakter.</FieldHint>
        )}
      </Field>

      {mode === "buat" && anggota.length > 0 ? (
        <Field salah={Boolean(salahPj)}>
          <FieldLabel>PJ awal (opsional, maksimal 2 orang)</FieldLabel>
          <div className="kelas-pilih-pj">
            {anggota.map((item) => {
              const dipilih = pjTerpilih.includes(item.userId);
              const penuh = !dipilih && pjTerpilih.length >= 2;
              return (
                <Checkbox
                  key={item.userId}
                  checked={dipilih}
                  disabled={penuh}
                  onChange={() => togglePj(item.userId)}
                  label={`${item.name} (${item.peran})`}
                />
              );
            })}
          </div>
          {salahPj ? (
            <FieldError>{salahPj}</FieldError>
          ) : (
            <FieldHint>
              PJ juga bisa ditunjuk atau dicabut kapan saja di bagian Penanggung Jawab (PJ).
            </FieldHint>
          )}
        </Field>
      ) : null}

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
          {mode === "buat" ? "Tambah subkelas" : "Simpan"}
        </TombolKertas>
      </div>
    </form>
  );
}
