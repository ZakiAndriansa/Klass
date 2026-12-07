"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { CalendarDays, Clock, Pencil, Plus, Trash2, Users } from "lucide-react";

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
import type { ScheduleDto } from "@/types/api/schedule";

import { pesanField, totalJamJadwal, URUTAN_HARI, weekdayDariHari } from "./bantuan";
import type { HariKelas, JadwalItem, SubkelasItem } from "./tipe";

/**
 * Jadwal mingguan kelas dengan filter hari (Senin–Minggu), perhitungan durasi
 * nyata, serta tambah/ubah/hapus jadwal untuk admin kelas dan PJ subkelas.
 */
export function JadwalKelas({
  jadwal,
  subkelas,
  akses,
  hariIni,
}: {
  jadwal: JadwalItem[];
  subkelas: SubkelasItem[];
  akses: AksesKelas;
  hariIni: HariKelas;
}) {
  const router = useRouter();
  const { daftar: daftarToast, tampilkan, tutup } = useToast();

  const [filter, setFilter] = useState<HariKelas | "Semua">("Semua");
  const [tambahTerbuka, setTambahTerbuka] = useState(false);
  const [ubahTarget, setUbahTarget] = useState<JadwalItem | null>(null);
  const [hapusTarget, setHapusTarget] = useState<JadwalItem | null>(null);
  const [menghapus, setMenghapus] = useState(false);
  const [galatHapus, setGalatHapus] = useState<string | null>(null);

  const subkelasDikelola = useMemo(
    () => subkelas.filter((item) => bolehKelolaSubkelas(akses, item.id)),
    [akses, subkelas],
  );

  const hariTampil = filter === "Semua" ? URUTAN_HARI : [filter];
  const jumlahPerHari = useMemo(() => {
    const peta = new Map<HariKelas, number>();
    for (const sesi of jadwal) {
      peta.set(sesi.hari, (peta.get(sesi.hari) ?? 0) + 1);
    }
    return peta;
  }, [jadwal]);

  const jumlahMapel = new Set(jadwal.map((sesi) => sesi.subclassId)).size;
  const totalJam = totalJamJadwal(jadwal);

  async function hapusJadwal() {
    if (!hapusTarget) return;
    setMenghapus(true);
    setGalatHapus(null);
    try {
      await api<null>(`/subclasses/${hapusTarget.subclassId}/schedules/${hapusTarget.id}`, {
        method: "DELETE",
      });
      const label = `${hapusTarget.subclassName} (${hapusTarget.hari}, ${hapusTarget.startTime})`;
      setHapusTarget(null);
      router.refresh();
      tampilkan(`Jadwal ${label} dihapus.`, "sukses");
    } catch (kesalahan) {
      setGalatHapus(kesalahan instanceof ApiError ? kesalahan.message : "Gagal menghapus jadwal.");
    } finally {
      setMenghapus(false);
    }
  }

  return (
    <div className="kelas-jadwal">
      <div className="kelas-toolbar kelas-toolbar--jadwal">
        <div className="kelas-filter" role="group" aria-label="Filter hari jadwal">
          <button
            type="button"
            className={cn("kelas-filter__chip", filter === "Semua" && "is-active")}
            aria-pressed={filter === "Semua"}
            onClick={() => setFilter("Semua")}
          >
            Semua
            <span className="kelas-filter__hitung">{jadwal.length}</span>
          </button>
          {URUTAN_HARI.map((hari) => (
            <button
              key={hari}
              type="button"
              className={cn("kelas-filter__chip", filter === hari && "is-active")}
              aria-pressed={filter === hari}
              onClick={() => setFilter(hari)}
              disabled={(jumlahPerHari.get(hari) ?? 0) === 0}
            >
              {hari}
              <span className="kelas-filter__hitung">{jumlahPerHari.get(hari) ?? 0}</span>
            </button>
          ))}
        </div>

        {subkelasDikelola.length > 0 ? (
          <TombolKertas variant="primary" size="sm" onClick={() => setTambahTerbuka(true)}>
            <Plus size={15} aria-hidden="true" />
            Tambah jadwal
          </TombolKertas>
        ) : null}
      </div>

      <dl className="kelas-ringkas-strip">
        <div>
          <dt>
            <CalendarDays size={15} aria-hidden="true" />
            Sesi per minggu
          </dt>
          <dd>{jadwal.length} sesi</dd>
        </div>
        <div>
          <dt>
            <Clock size={15} aria-hidden="true" />
            Total durasi mingguan
          </dt>
          <dd>{totalJam}</dd>
        </div>
        <div>
          <dt>
            <Users size={15} aria-hidden="true" />
            Subkelas terjadwal
          </dt>
          <dd>{jumlahMapel} subkelas</dd>
        </div>
      </dl>

      <div className="kelas-hari-daftar">
        {hariTampil.map((hari) => {
          const sesi = jadwal
            .filter((item) => item.hari === hari)
            .sort((a, b) => a.startTime.localeCompare(b.startTime));

          if (sesi.length === 0) return null;

          return (
            <section key={hari} className="kelas-hari" aria-labelledby={`hari-${hari}`}>
              <header className="kelas-hari__kepala">
                <h2 id={`hari-${hari}`} className="kelas-hari__nama">
                  {hari}
                </h2>
                {hari === hariIni ? (
                  <span className="kelas-lencana kelas-lencana--kuning">Hari ini</span>
                ) : null}
                <span className="kelas-hari__jumlah">{sesi.length} sesi</span>
              </header>

              <ul className="kelas-hari__daftar">
                {sesi.map((item) => {
                  const bolehKelola = bolehKelolaSubkelas(akses, item.subclassId);

                  return (
                    <li key={item.id} className="kelas-jadwal-baris">
                      <div className="kelas-jadwal-baris__jam">
                        <strong>{item.startTime}</strong>
                        <span>{item.endTime}</span>
                      </div>

                      <span
                        className={`kelas-jadwal-baris__aksen kelas-pita--${item.warna}`}
                        aria-hidden="true"
                      />

                      <div className="kelas-jadwal-baris__utama">
                        <div className="kelas-jadwal-baris__atas">
                          <span className="kelas-jadwal-baris__mapel">{item.subclassName}</span>
                          {bolehKelola ? (
                            <div className="kelas-mapel__aksi">
                              <button
                                type="button"
                                className="kelas-ikon-tombol"
                                aria-label={`Ubah jadwal ${item.subclassName} ${item.hari} ${item.startTime}`}
                                onClick={() => setUbahTarget(item)}
                              >
                                <Pencil size={14} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                className="kelas-ikon-tombol kelas-ikon-tombol--bahaya"
                                aria-label={`Hapus jadwal ${item.subclassName} ${item.hari} ${item.startTime}`}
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

                        <p className="kelas-jadwal-baris__meta">
                          <Clock size={14} aria-hidden="true" />
                          {item.startTime}–{item.endTime} WIB
                          {item.pjNames.length > 0 ? (
                            <>
                              <span>·</span>
                              <Users size={14} aria-hidden="true" />
                              PJ {item.pjNames.join(", ")}
                            </>
                          ) : null}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>

      {hariTampil.every((hari) => !jadwal.some((item) => item.hari === hari)) ? (
        <div className="kelas-kosong">
          <CalendarDays size={22} aria-hidden="true" />
          <h3>
            {jadwal.length === 0 ? "Belum ada jadwal mingguan" : "Tidak ada sesi di hari ini"}
          </h3>
          <p>
            {jadwal.length === 0
              ? subkelas.length === 0
                ? "Buat subkelas terlebih dahulu di beranda kelas untuk menambahkan jadwal."
                : subkelasDikelola.length > 0
                  ? "Tambahkan jadwal rutin mingguan untuk subkelas yang kamu kelola."
                  : "PJ atau admin kelas belum menambahkan jadwal mingguan."
              : "Pilih hari lain atau lihat seluruh jadwal minggu."}
          </p>
          {jadwal.length === 0 && subkelasDikelola.length > 0 ? (
            <TombolKertas variant="primary" size="sm" onClick={() => setTambahTerbuka(true)}>
              <Plus size={15} aria-hidden="true" />
              Tambah jadwal pertama
            </TombolKertas>
          ) : null}
        </div>
      ) : null}

      <p className="kelas-catatan-kaki">
        Jadwal bersifat mingguan tetap (Senin–Minggu, format 24 jam).
      </p>

      <Dialog
        terbuka={tambahTerbuka}
        saatTutup={() => setTambahTerbuka(false)}
        judul="Tambah jadwal mingguan"
      >
        {tambahTerbuka ? (
          <FormJadwal
            mode="buat"
            subkelasDikelola={subkelasDikelola}
            hariAwal={filter === "Semua" ? hariIni : filter}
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
        judul="Ubah jadwal mingguan"
      >
        {ubahTarget ? (
          <FormJadwal
            mode="ubah"
            subkelasDikelola={subkelasDikelola}
            awal={ubahTarget}
            hariAwal={ubahTarget.hari}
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
        judul="Hapus jadwal?"
      >
        {hapusTarget ? (
          <div className="kelas-dialog-form">
            <p className="kelas-dialog-teks">
              Jadwal <strong>{hapusTarget.subclassName}</strong> pada{" "}
              <strong>
                {hapusTarget.hari}, {hapusTarget.startTime}–{hapusTarget.endTime}
              </strong>{" "}
              akan dihapus.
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
                onClick={() => void hapusJadwal()}
              >
                Hapus jadwal
              </TombolKertas>
            </div>
          </div>
        ) : null}
      </Dialog>

      <ToastRegion daftar={daftarToast} saatTutup={tutup} />
    </div>
  );
}

function FormJadwal({
  mode,
  subkelasDikelola,
  awal,
  hariAwal,
  saatSelesai,
  saatBatal,
}: {
  mode: "buat" | "ubah";
  subkelasDikelola: SubkelasItem[];
  awal?: JadwalItem;
  hariAwal: HariKelas;
  saatSelesai: (pesan: string) => void;
  saatBatal: () => void;
}) {
  const router = useRouter();
  const [subclassId, setSubclassId] = useState(awal?.subclassId ?? subkelasDikelola[0]?.id ?? "");
  const [weekday, setWeekday] = useState(awal?.weekday ?? weekdayDariHari(hariAwal));
  const [startTime, setStartTime] = useState(awal?.startTime ?? "08:00");
  const [endTime, setEndTime] = useState(awal?.endTime ?? "09:40");
  const [menyimpan, setMenyimpan] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [salahMulai, setSalahMulai] = useState<string | null>(null);
  const [salahSelesai, setSalahSelesai] = useState<string | null>(null);

  const bolehSimpan = Boolean(subclassId) && startTime.length === 5 && endTime.length === 5;

  async function simpan(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!bolehSimpan) return;

    setMenyimpan(true);
    setGalat(null);
    setSalahMulai(null);
    setSalahSelesai(null);

    try {
      if (mode === "buat") {
        await api<ScheduleDto>(`/subclasses/${subclassId}/schedules`, {
          method: "POST",
          body: JSON.stringify({ weekday, startTime, endTime }),
        });
        router.refresh();
        saatSelesai("Jadwal baru ditambahkan.");
      } else if (awal) {
        await api<ScheduleDto>(`/subclasses/${awal.subclassId}/schedules/${awal.id}`, {
          method: "PATCH",
          body: JSON.stringify({ weekday, startTime, endTime }),
        });
        router.refresh();
        saatSelesai("Jadwal diperbarui.");
      }
    } catch (kesalahan) {
      if (kesalahan instanceof ApiError) {
        const pMulai = pesanField(kesalahan.details, "startTime");
        const pSelesai = pesanField(kesalahan.details, "endTime");
        if (pMulai) setSalahMulai(pMulai);
        if (pSelesai) setSalahSelesai(pSelesai);
        if (!pMulai && !pSelesai) setGalat(kesalahan.message);
      } else {
        setGalat("Tidak bisa menghubungi server. Coba lagi.");
      }
    } finally {
      setMenyimpan(false);
    }
  }

  return (
    <form className="kelas-dialog-form" onSubmit={simpan}>
      {mode === "buat" ? (
        <Field>
          <FieldLabel htmlFor="jadwal-subkelas">Subkelas / Mata kuliah</FieldLabel>
          <FieldSelect
            id="jadwal-subkelas"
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
      ) : (
        <p className="kelas-dialog-teks">
          Subkelas: <strong>{awal?.subclassName}</strong>
        </p>
      )}

      <Field>
        <FieldLabel htmlFor="jadwal-hari">Hari</FieldLabel>
        <FieldSelect
          id="jadwal-hari"
          value={String(weekday)}
          onChange={(e) => setWeekday(Number(e.target.value))}
        >
          {URUTAN_HARI.map((hari, idx) => (
            <option key={hari} value={String(idx + 1)}>
              {hari}
            </option>
          ))}
        </FieldSelect>
      </Field>

      <div className="kelas-dialog-dua-kolom">
        <Field salah={Boolean(salahMulai)}>
          <FieldLabel htmlFor="jadwal-mulai">Jam mulai</FieldLabel>
          <FieldInput
            id="jadwal-mulai"
            type="time"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
          />
          {salahMulai ? <FieldError>{salahMulai}</FieldError> : null}
        </Field>

        <Field salah={Boolean(salahSelesai)}>
          <FieldLabel htmlFor="jadwal-selesai">Jam selesai</FieldLabel>
          <FieldInput
            id="jadwal-selesai"
            type="time"
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
          />
          {salahSelesai ? <FieldError>{salahSelesai}</FieldError> : null}
        </Field>
      </div>

      <FieldHint>Format 24 jam (HH:MM). Jam selesai harus setelah jam mulai.</FieldHint>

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
          {mode === "buat" ? "Simpan jadwal" : "Simpan perubahan"}
        </TombolKertas>
      </div>
    </form>
  );
}
