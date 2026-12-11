"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  Bell,
  BellRing,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  CircleDot,
  Clock,
  GripVertical,
  ListChecks,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";

import { AvatarPengguna } from "@/components/shared/avatar-pengguna";
import { Dialog } from "@/components/shared/dialog";
import {
  Field,
  FieldError,
  FieldHint,
  FieldInput,
  FieldLabel,
  FieldSelect,
  FieldTextarea,
} from "@/components/shared/form";
import { TeksDenganTautan } from "@/components/shared/tautan-ringkas";
import { ToastRegion, useToast } from "@/components/shared/toast";
import { TombolKertas } from "@/components/shared/tombol-kertas";
import { api, ApiError } from "@/lib/api-client";
import { bolehKelolaSubkelas, hakKelas, type AksesKelas } from "@/lib/akses-kelas";
import { adaTautan } from "@/lib/tautan-ringkas";
import { cn } from "@/lib/utils";
import type {
  AssignmentDetailDto,
  AssignmentProgressDto,
  AssignmentReminderDto,
  ClassProgressDto,
} from "@/types/api/assignment";

import { formatTanggalJam, gayaWarnaSubkelas, pesanField } from "./bantuan";
import type { StatusTugas, SubkelasItem, TugasItem } from "./tipe";

const kolom: { id: StatusTugas; judul: string }[] = [
  { id: "todo", judul: "Belum mulai" },
  { id: "doing", judul: "Sedang dikerjakan" },
  { id: "done", judul: "Selesai" },
];

const labelStatusPendek: Record<StatusTugas, string> = {
  todo: "Belum mulai",
  doing: "Dikerjakan",
  done: "Selesai",
};

const PRESET_PENGINGAT = [
  { id: "h-3", label: "H-3 (3 hari)", keterangan: "3 hari", offsetMs: 3 * 24 * 60 * 60 * 1000 },
  { id: "h-1", label: "H-1 (1 hari)", keterangan: "24 jam", offsetMs: 24 * 60 * 60 * 1000 },
  { id: "h-3j", label: "3 jam sebelum", keterangan: "3 jam", offsetMs: 3 * 60 * 60 * 1000 },
  { id: "h-1j", label: "1 jam sebelum", keterangan: "1 jam", offsetMs: 60 * 60 * 1000 },
] as const;

type FilterStatusAnggota = "semua" | "tuntas" | "jalan" | "belum";

function keInputDatetimeLokal(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function dariInputDatetimeLokal(nilai: string): string | null {
  if (!nilai) return null;
  const d = new Date(nilai);
  if (Number.isNaN(d.getTime())) return null;
  return new Date(Math.floor(d.getTime() / 1000) * 1000).toISOString();
}

function detikDariIso(iso: string): number {
  return Math.floor(Date.parse(iso) / 1000);
}

function samaDaftarPengingat(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const sa = [...a].map(detikDariIso).sort((x, y) => x - y);
  const sb = [...b].map(detikDariIso).sort((x, y) => x - y);
  return sa.every((val, idx) => val === sb[idx]);
}

/**
 * Papan progress tugas kelas:
 * - Tab "Papan saya": semua anggota menggeser atau memilih status tugasnya sendiri
 *   (`PUT /api/v1/subclasses/{subclassId}/assignments/{assignmentId}/progress`), tersimpan di DB.
 * - Tambah (`POST`), Ubah (`GET` + `PATCH`), dan Hapus (`DELETE`) tugas termasuk
 *   pengaturan jadwal pengingat (`reminderTimes`, maks 2) untuk Admin kelas & PJ subkelas.
 * - Tab "Progres anggota": khusus Admin kelas (seluruh subkelas) & PJ subkelas (subkelas yang dipegang)
 *   untuk memantau rekap per tugas dan status pengerjaan tiap anggota aktif.
 */
export function PapanProgress({
  tugasAwal,
  subkelas,
  akses,
  penggunaId,
  namaSaya,
  statusAwal,
  progresKelasAwal,
}: {
  tugasAwal: TugasItem[];
  subkelas: SubkelasItem[];
  akses: AksesKelas;
  penggunaId: string;
  namaSaya: string;
  statusAwal: Record<string, StatusTugas>;
  progresKelasAwal: ClassProgressDto | null;
}) {
  const router = useRouter();
  const hak = hakKelas(akses);
  const { daftar: daftarToast, tampilkan, tutup } = useToast();

  const subkelasDikelola = useMemo(
    () => subkelas.filter((item) => bolehKelolaSubkelas(akses, item.id)),
    [akses, subkelas],
  );

  const petaSubkelas = useMemo(() => new Map(subkelas.map((item) => [item.id, item])), [subkelas]);

  const bolehUbahStatusPribadi = hak.sudahAnggota && !hak.terkunci;
  const bolehLihatAnggota = progresKelasAwal !== null;

  const [tabAktif, setTabAktif] = useState<"papan" | "anggota">("papan");
  const [kolomMobile, setKolomMobile] = useState<StatusTugas>("todo");
  const [statusSaya, setStatusSaya] = useState<Record<string, StatusTugas>>(statusAwal);
  const [menyimpanStatusId, setMenyimpanStatusId] = useState<string | null>(null);

  const [tambahTerbuka, setTambahTerbuka] = useState(false);
  const [ubahTarget, setUbahTarget] = useState<TugasItem | null>(null);
  const [hapusTarget, setHapusTarget] = useState<TugasItem | null>(null);
  const [menghapus, setMenghapus] = useState(false);
  const [galatHapus, setGalatHapus] = useState<string | null>(null);

  const [seretId, setSeretId] = useState<string | null>(null);
  const [kolomHover, setKolomHover] = useState<StatusTugas | null>(null);

  // Filter untuk tab "Progres anggota"
  const [filterSubkelasId, setFilterSubkelasId] = useState<string>("semua");
  const [cariAnggota, setCariAnggota] = useState("");
  const [filterStatusAnggota, setFilterStatusAnggota] = useState<FilterStatusAnggota>("semua");
  const [anggotaTerbukaId, setAnggotaTerbukaId] = useState<string | null>(null);

  const jumlah = useMemo(() => {
    return {
      todo: tugasAwal.filter((item) => (statusSaya[item.id] ?? "todo") === "todo").length,
      doing: tugasAwal.filter((item) => statusSaya[item.id] === "doing").length,
      done: tugasAwal.filter((item) => statusSaya[item.id] === "done").length,
    };
  }, [statusSaya, tugasAwal]);

  const persenSaya =
    tugasAwal.length === 0 ? 0 : Math.round((jumlah.done / tugasAwal.length) * 100);

  const subkelasTerpantau = useMemo(() => {
    if (!progresKelasAwal) return [];
    if (progresKelasAwal.managedSubclassIds === null) return subkelas;
    const izin = new Set(progresKelasAwal.managedSubclassIds);
    return subkelas.filter((s) => izin.has(s.id));
  }, [progresKelasAwal, subkelas]);

  const progresKelasTersinkron = useMemo(() => {
    if (!progresKelasAwal) return null;

    const tugasTersaring =
      filterSubkelasId === "semua"
        ? progresKelasAwal.assignments
        : progresKelasAwal.assignments.filter((t) => t.subclassId === filterSubkelasId);

    const anggotaTersinkron = progresKelasAwal.members.map((anggota) => {
      if (anggota.userId !== penggunaId) return anggota;
      return {
        ...anggota,
        statuses: { ...anggota.statuses, ...statusSaya },
      };
    });

    const totalAnggota = anggotaTersinkron.length;

    const rekapTugas = tugasTersaring.map((tugas) => {
      let doing = 0;
      let done = 0;
      for (const anggota of anggotaTersinkron) {
        const st = anggota.statuses[tugas.id] ?? "todo";
        if (st === "doing") doing += 1;
        else if (st === "done") done += 1;
      }
      const todo = Math.max(0, totalAnggota - doing - done);
      return { ...tugas, counts: { todo, doing, done } };
    });

    const barisAnggota = anggotaTersinkron.map((anggota) => {
      let selesai = 0;
      let dikerjakan = 0;
      for (const tugas of tugasTersaring) {
        const st = anggota.statuses[tugas.id] ?? "todo";
        if (st === "done") selesai += 1;
        else if (st === "doing") dikerjakan += 1;
      }
      const total = tugasTersaring.length;
      const persen = total === 0 ? 0 : Math.round((selesai / total) * 100);
      const kategori: Exclude<FilterStatusAnggota, "semua"> =
        total > 0 && selesai === total
          ? "tuntas"
          : selesai > 0 || dikerjakan > 0
            ? "jalan"
            : "belum";

      return {
        ...anggota,
        selesai,
        dikerjakan,
        total,
        persen,
        kategori,
      };
    });

    return {
      tugas: rekapTugas,
      anggota: barisAnggota,
      ringkas: {
        totalAnggota,
        tuntas: barisAnggota.filter((a) => a.kategori === "tuntas").length,
        jalan: barisAnggota.filter((a) => a.kategori === "jalan").length,
        belum: barisAnggota.filter((a) => a.kategori === "belum").length,
      },
    };
  }, [filterSubkelasId, penggunaId, progresKelasAwal, statusSaya]);

  const anggotaTersaring = useMemo(() => {
    if (!progresKelasTersinkron) return [];
    const kueri = cariAnggota.trim().toLowerCase();
    return progresKelasTersinkron.anggota.filter((item) => {
      const cocokStatus = filterStatusAnggota === "semua" || item.kategori === filterStatusAnggota;
      const cocokNama = kueri.length === 0 || item.name.toLowerCase().includes(kueri);
      return cocokStatus && cocokNama;
    });
  }, [cariAnggota, filterStatusAnggota, progresKelasTersinkron]);

  async function ubahStatus(itemTugas: TugasItem, statusBaru: StatusTugas) {
    if (!bolehUbahStatusPribadi) return;

    const statusSebelumnya = statusSaya[itemTugas.id] ?? "todo";
    if (statusSebelumnya === statusBaru) return;

    setStatusSaya((lama) => ({ ...lama, [itemTugas.id]: statusBaru }));
    setMenyimpanStatusId(itemTugas.id);

    try {
      await api<AssignmentProgressDto>(
        `/subclasses/${itemTugas.subclassId}/assignments/${itemTugas.id}/progress`,
        {
          method: "PUT",
          body: JSON.stringify({ status: statusBaru }),
        },
      );
      router.refresh();
    } catch (kesalahan) {
      setStatusSaya((lama) => ({ ...lama, [itemTugas.id]: statusSebelumnya }));
      tampilkan(
        kesalahan instanceof ApiError
          ? kesalahan.message
          : "Gagal menyimpan progres tugas. Coba lagi.",
        "error",
      );
    } finally {
      setMenyimpanStatusId(null);
    }
  }

  async function konfirmasiHapusTugas() {
    if (!hapusTarget) return;
    setMenghapus(true);
    setGalatHapus(null);
    try {
      await api<null>(`/subclasses/${hapusTarget.subclassId}/assignments/${hapusTarget.id}`, {
        method: "DELETE",
      });
      const judul = hapusTarget.title;
      setHapusTarget(null);
      router.refresh();
      tampilkan(`Tugas "${judul}" dihapus.`, "sukses");
    } catch (kesalahan) {
      setGalatHapus(kesalahan instanceof ApiError ? kesalahan.message : "Gagal menghapus tugas.");
    } finally {
      setMenghapus(false);
    }
  }

  function jatuhkan(e: React.DragEvent<HTMLDivElement>, status: StatusTugas) {
    e.preventDefault();
    const id = seretId ?? e.dataTransfer.getData("text/plain");
    const target = tugasAwal.find((t) => t.id === id);
    if (target) void ubahStatus(target, status);
    setSeretId(null);
    setKolomHover(null);
  }

  return (
    <div className="papan">
      <div className="papan__ringkas">
        <div className="papan__ringkas-utama">
          <span className="papan__ringkas-label">Progres tugas saya</span>
          <strong className="papan__ringkas-angka">
            {persenSaya}
            <span>%</span>
          </strong>
          <div
            className="kelas-progres-bar kelas-progres-bar--tebal"
            role="progressbar"
            aria-valuenow={persenSaya}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Progres tugas pribadi"
          >
            <span style={{ width: `${persenSaya}%` }} />
          </div>
          <span className="papan__ringkas-ket">
            {jumlah.done} dari {tugasAwal.length} tugas selesai · {namaSaya}
          </span>
        </div>

        <ul className="papan__stat">
          <li>
            <Circle size={15} aria-hidden="true" className="kelas-ikon-todo" />
            <strong>{jumlah.todo}</strong>
            <span>Belum mulai</span>
          </li>
          <li>
            <CircleDot size={15} aria-hidden="true" className="kelas-ikon-doing" />
            <strong>{jumlah.doing}</strong>
            <span>Dikerjakan</span>
          </li>
          <li>
            <CheckCircle2 size={15} aria-hidden="true" className="kelas-ikon-done" />
            <strong>{jumlah.done}</strong>
            <span>Selesai</span>
          </li>
        </ul>
      </div>

      {bolehLihatAnggota || subkelasDikelola.length > 0 ? (
        <div className="papan__toolbar">
          {bolehLihatAnggota ? (
            <div className="papan__tablist" role="group" aria-label="Tampilan papan progress">
              <button
                type="button"
                className={cn("papan__tab", tabAktif === "papan" && "is-active")}
                aria-pressed={tabAktif === "papan"}
                onClick={() => setTabAktif("papan")}
              >
                <ListChecks size={15} aria-hidden="true" />
                Papan saya
              </button>
              <button
                type="button"
                className={cn("papan__tab", tabAktif === "anggota" && "is-active")}
                aria-pressed={tabAktif === "anggota"}
                onClick={() => setTabAktif("anggota")}
              >
                <Users size={15} aria-hidden="true" />
                Progres anggota
                {progresKelasTersinkron ? (
                  <span className="kelas-filter__hitung">
                    {progresKelasTersinkron.ringkas.totalAnggota}
                  </span>
                ) : null}
              </button>
            </div>
          ) : (
            <span className="kelas-panel__catatan">
              Admin kelas & PJ subkelas bisa menambah, mengubah, dan mengatur pengingat tugas.
            </span>
          )}

          {subkelasDikelola.length > 0 ? (
            <TombolKertas variant="primary" size="sm" onClick={() => setTambahTerbuka(true)}>
              <Plus size={15} aria-hidden="true" />
              Tambah tugas
            </TombolKertas>
          ) : null}
        </div>
      ) : null}

      {tabAktif === "papan" ? (
        <>
          <div className="papan-mobile-tabs" role="tablist" aria-label="Pilih kolom status tugas">
            {kolom.map((item) => {
              const jumlah = tugasAwal.filter(
                (tugasItem) => (statusSaya[tugasItem.id] ?? "todo") === item.id,
              ).length;
              const aktif = kolomMobile === item.id;
              const labelRingkas =
                item.id === "todo" ? "Belum" : item.id === "doing" ? "Jalan" : "Selesai";

              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={aktif}
                  className={cn("papan-mobile-tabs__btn", aktif && "is-active")}
                  onClick={() => setKolomMobile(item.id)}
                >
                  <span
                    className={`papan-kolom__titik papan-kolom__titik--${item.id}`}
                    aria-hidden="true"
                  />
                  <span>{labelRingkas}</span>
                  <span className="papan-mobile-tabs__jumlah">{jumlah}</span>
                </button>
              );
            })}
          </div>

          <div className="papan__kolom-grid" role="region" aria-label="Papan progress saya">
            {kolom.map((item) => {
              const daftar = tugasAwal.filter(
                (tugasItem) => (statusSaya[tugasItem.id] ?? "todo") === item.id,
              );

              return (
                <section
                  key={item.id}
                  className={cn("papan-kolom", kolomMobile === item.id && "is-mobile-aktif")}
                  aria-labelledby={`kolom-${item.id}`}
                >
                  <header className="papan-kolom__kepala">
                    <h2 id={`kolom-${item.id}`} className="papan-kolom__judul">
                      <span
                        className={`papan-kolom__titik papan-kolom__titik--${item.id}`}
                        aria-hidden="true"
                      />
                      {item.judul}
                    </h2>
                    <span className="papan-kolom__hitung">{daftar.length}</span>
                  </header>

                  <div
                    className={cn(
                      "papan-kolom__isi",
                      bolehUbahStatusPribadi && kolomHover === item.id && "is-drag-over",
                    )}
                    onDragOver={(e) => {
                      if (!bolehUbahStatusPribadi) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      if (kolomHover !== item.id) setKolomHover(item.id);
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node)) setKolomHover(null);
                    }}
                    onDrop={(e) => {
                      if (!bolehUbahStatusPribadi) return;
                      jatuhkan(e, item.id);
                    }}
                  >
                    {daftar.map((itemTugas) => {
                      const status = statusSaya[itemTugas.id] ?? "todo";
                      const bolehKelola = bolehKelolaSubkelas(akses, itemTugas.subclassId);
                      const sub = petaSubkelas.get(itemTugas.subclassId);

                      return (
                        <article
                          key={itemTugas.id}
                          className={cn(
                            "papan-kartu",
                            sub && "papan-kartu--berwarna",
                            seretId === itemTugas.id && "is-dragging",
                          )}
                          style={gayaWarnaSubkelas(sub?.color)}
                          draggable={bolehUbahStatusPribadi}
                          onDragStart={(e) => {
                            if (!bolehUbahStatusPribadi) return;
                            setSeretId(itemTugas.id);
                            e.dataTransfer.effectAllowed = "move";
                            e.dataTransfer.setData("text/plain", itemTugas.id);
                          }}
                          onDragEnd={() => {
                            setSeretId(null);
                            setKolomHover(null);
                          }}
                        >
                          <div className="papan-kartu__atas">
                            <span className="kelas-lencana papan-kartu__subkelas">
                              {itemTugas.subclassName}
                            </span>
                            {bolehKelola ? (
                              <div className="papan-kartu__aksi">
                                <button
                                  type="button"
                                  className="kelas-ikon-tombol"
                                  onClick={() => setUbahTarget(itemTugas)}
                                  aria-label={`Ubah tugas & pengingat ${itemTugas.title}`}
                                  title="Ubah tugas & pengingat"
                                >
                                  <Pencil size={13} aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  className="kelas-ikon-tombol kelas-ikon-tombol--bahaya"
                                  onClick={() => {
                                    setGalatHapus(null);
                                    setHapusTarget(itemTugas);
                                  }}
                                  aria-label={`Hapus tugas ${itemTugas.title}`}
                                  title="Hapus tugas"
                                >
                                  <Trash2 size={13} aria-hidden="true" />
                                </button>
                              </div>
                            ) : null}
                          </div>

                          <h3 className="papan-kartu__judul">{itemTugas.title}</h3>
                          {itemTugas.description ? (
                            <p className="papan-kartu__deskripsi">
                              <TeksDenganTautan teks={itemTugas.description} />
                            </p>
                          ) : null}

                          <div className="papan-kartu__meta">
                            <span>
                              <CalendarDays size={13} aria-hidden="true" />
                              {itemTugas.deadline}
                            </span>
                          </div>

                          <div className="papan-kartu__kaki">
                            <label className="sr-only" htmlFor={`status-${itemTugas.id}`}>
                              Status tugas {itemTugas.title}
                            </label>
                            <select
                              id={`status-${itemTugas.id}`}
                              className="kelas-pilih kelas-pilih--kecil"
                              value={status}
                              disabled={
                                !bolehUbahStatusPribadi || menyimpanStatusId === itemTugas.id
                              }
                              onChange={(e) =>
                                void ubahStatus(itemTugas, e.target.value as StatusTugas)
                              }
                            >
                              {kolom.map((pilihan) => (
                                <option key={pilihan.id} value={pilihan.id}>
                                  {pilihan.judul}
                                </option>
                              ))}
                            </select>
                            {bolehUbahStatusPribadi ? (
                              <span className="papan-kartu__pegangan" aria-hidden="true">
                                <GripVertical size={15} />
                              </span>
                            ) : null}
                          </div>
                        </article>
                      );
                    })}

                    {daftar.length === 0 ? (
                      <p className="papan-kolom__kosong">
                        {item.id === "todo"
                          ? "Tidak ada tugas yang menunggu."
                          : item.id === "doing"
                            ? "Tarik kartu ke sini saat mulai mengerjakan."
                            : "Kartu yang selesai akan muncul di sini."}
                      </p>
                    ) : null}
                  </div>
                </section>
              );
            })}
          </div>
        </>
      ) : progresKelasTersinkron ? (
        <div className="papan-anggota" role="region" aria-label="Tracking progres anggota">
          {subkelasTerpantau.length > 1 ? (
            <div className="kelas-filter" role="group" aria-label="Saring subkelas">
              <button
                type="button"
                className={cn("kelas-filter__chip", filterSubkelasId === "semua" && "is-active")}
                aria-pressed={filterSubkelasId === "semua"}
                onClick={() => setFilterSubkelasId("semua")}
              >
                Semua ({progresKelasAwal?.assignments.length ?? 0})
              </button>
              {subkelasTerpantau.map((sub) => {
                const hitung =
                  progresKelasAwal?.assignments.filter((t) => t.subclassId === sub.id).length ?? 0;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    className={cn("kelas-filter__chip", filterSubkelasId === sub.id && "is-active")}
                    aria-pressed={filterSubkelasId === sub.id}
                    onClick={() => setFilterSubkelasId(sub.id)}
                  >
                    <span
                      className="kelas-folder-dot kelas-pita--subkelas"
                      style={gayaWarnaSubkelas(sub.color)}
                      aria-hidden="true"
                    />
                    {sub.name}
                    <span className="kelas-filter__hitung">{hitung}</span>
                  </button>
                );
              })}
            </div>
          ) : progresKelasAwal?.managedSubclassIds !== null && subkelasTerpantau.length === 1 ? (
            <p className="kelas-panel__catatan">
              Menampilkan rekap progres khusus subkelas yang kamu pegang:{" "}
              <strong>{subkelasTerpantau[0]?.name}</strong>.
            </p>
          ) : null}

          <dl className="papan-anggota__ringkas">
            <div>
              <dt>Anggota aktif</dt>
              <dd>{progresKelasTersinkron.ringkas.totalAnggota}</dd>
            </div>
            <div>
              <dt>Tuntas semua</dt>
              <dd>{progresKelasTersinkron.ringkas.tuntas}</dd>
            </div>
            <div>
              <dt>Sedang berjalan</dt>
              <dd>{progresKelasTersinkron.ringkas.jalan}</dd>
            </div>
            <div>
              <dt>Belum mulai</dt>
              <dd>{progresKelasTersinkron.ringkas.belum}</dd>
            </div>
          </dl>

          {/* Rekap per tugas */}
          <section className="kelas-panel" aria-labelledby="judul-rekap-tugas">
            <div className="kelas-panel__kepala">
              <h2 id="judul-rekap-tugas" className="kelas-panel__judul">
                <ListChecks size={18} aria-hidden="true" />
                Rekap per tugas
              </h2>
              <span className="kelas-panel__catatan">
                {progresKelasTersinkron.tugas.length} tugas dipantau
              </span>
            </div>

            {progresKelasTersinkron.tugas.length > 0 ? (
              <ul className="papan-rekap">
                {progresKelasTersinkron.tugas.map((tugas) => {
                  const sub = petaSubkelas.get(tugas.subclassId);
                  const total = progresKelasTersinkron.ringkas.totalAnggota;
                  const persenDone =
                    total === 0 ? 0 : Math.round((tugas.counts.done / total) * 100);
                  const persenDoing =
                    total === 0 ? 0 : Math.round((tugas.counts.doing / total) * 100);

                  return (
                    <li key={tugas.id} className="papan-rekap__baris">
                      <div className="papan-rekap__atas">
                        <div className="papan-rekap__judul">
                          <strong>{tugas.title}</strong>
                          <span>
                            {sub?.name ?? "Subkelas"} · Tenggat {formatTanggalJam(tugas.dueAt)}
                          </span>
                        </div>
                        <span className="papan-rekap__angka">
                          {tugas.counts.done}/{total} selesai
                        </span>
                      </div>

                      <div
                        className="papan-stack"
                        role="img"
                        aria-label={`${tugas.counts.done} selesai, ${tugas.counts.doing} dikerjakan, ${tugas.counts.todo} belum mulai`}
                      >
                        {persenDone > 0 ? (
                          <span
                            className="papan-stack__selesai"
                            style={{ width: `${persenDone}%` }}
                          />
                        ) : null}
                        {persenDoing > 0 ? (
                          <span
                            className="papan-stack__jalan"
                            style={{ width: `${persenDoing}%` }}
                          />
                        ) : null}
                      </div>

                      <div className="papan-rekap__ket">
                        <span>{tugas.counts.done} selesai</span>
                        <span>·</span>
                        <span>{tugas.counts.doing} dikerjakan</span>
                        <span>·</span>
                        <span>{tugas.counts.todo} belum mulai</span>
                        <span className="papan-rekap__persen">{persenDone}%</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="kelas-panel__catatan">
                Belum ada tugas pada subkelas yang dipilih untuk dipantau.
              </p>
            )}
          </section>

          {/* Daftar progres per anggota */}
          <section className="kelas-panel" aria-labelledby="judul-progres-anggota">
            <div className="kelas-panel__kepala">
              <h2 id="judul-progres-anggota" className="kelas-panel__judul">
                <Users size={18} aria-hidden="true" />
                Progres tiap anggota
              </h2>
              <span className="kelas-panel__catatan">
                Klik baris anggota untuk melihat rincian per tugas
              </span>
            </div>

            <div className="kelas-toolbar">
              <div className="kelas-cari">
                <Search size={17} aria-hidden="true" className="kelas-cari__ikon" />
                <label className="sr-only" htmlFor="cari-progres-anggota">
                  Cari anggota
                </label>
                <input
                  id="cari-progres-anggota"
                  type="search"
                  className="kelas-cari__input"
                  placeholder="Cari nama anggota…"
                  value={cariAnggota}
                  onChange={(e) => setCariAnggota(e.target.value)}
                />
                {cariAnggota.length > 0 ? (
                  <button
                    type="button"
                    className="kelas-cari__hapus"
                    onClick={() => setCariAnggota("")}
                    aria-label="Hapus pencarian anggota"
                  >
                    <X size={15} aria-hidden="true" />
                  </button>
                ) : null}
              </div>

              <div className="kelas-filter" role="group" aria-label="Saring status anggota">
                {(
                  [
                    ["semua", "Semua"],
                    ["tuntas", "Tuntas"],
                    ["jalan", "Berjalan"],
                    ["belum", "Belum mulai"],
                  ] as const
                ).map(([nilai, label]) => (
                  <button
                    key={nilai}
                    type="button"
                    className={cn(
                      "kelas-filter__chip",
                      filterStatusAnggota === nilai && "is-active",
                    )}
                    aria-pressed={filterStatusAnggota === nilai}
                    onClick={() => setFilterStatusAnggota(nilai)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {anggotaTersaring.length > 0 ? (
              <ul className="papan-anggota__daftar">
                {anggotaTersaring.map((anggota) => {
                  const terbuka = anggotaTerbukaId === anggota.userId;
                  const adalahSaya = anggota.userId === penggunaId;

                  return (
                    <li key={anggota.userId} className="papan-anggota__item">
                      <button
                        type="button"
                        className="papan-anggota__baris papan-anggota__baris--tombol"
                        aria-expanded={terbuka}
                        onClick={() =>
                          setAnggotaTerbukaId((lama) =>
                            lama === anggota.userId ? null : anggota.userId,
                          )
                        }
                      >
                        <AvatarPengguna nama={anggota.name} image={anggota.image} ukuran={36} />

                        <span className="papan-anggota__nama">
                          <strong>
                            {anggota.name}
                            {adalahSaya ? (
                              <span className="papan-anggota__saya"> (saya)</span>
                            ) : null}
                          </strong>
                          <span>
                            {anggota.role === "admin" ? "Admin kelas" : "Anggota"}
                            {anggota.dikerjakan > 0
                              ? ` · ${anggota.dikerjakan} sedang dikerjakan`
                              : ""}
                          </span>
                        </span>

                        <span className="papan-anggota__angka">
                          <strong>
                            {anggota.selesai}/{anggota.total}
                          </strong>
                          <span>selesai</span>
                        </span>

                        <span className="papan-anggota__bar">
                          <span className="kelas-progres-bar" aria-hidden="true">
                            <span style={{ width: `${anggota.persen}%` }} />
                          </span>
                          <span className="papan-anggota__persen">{anggota.persen}%</span>
                        </span>

                        <span className="papan-anggota__kanan">
                          <span
                            className={cn(
                              "papan-status",
                              anggota.kategori === "tuntas" && "papan-status--selesai",
                              anggota.kategori === "jalan" && "papan-status--jalan",
                              anggota.kategori === "belum" && "papan-status--belum",
                            )}
                          >
                            {anggota.kategori === "tuntas"
                              ? "Tuntas"
                              : anggota.kategori === "jalan"
                                ? "Berjalan"
                                : "Belum"}
                          </span>
                          {terbuka ? (
                            <ChevronUp size={15} aria-hidden="true" />
                          ) : (
                            <ChevronDown size={15} aria-hidden="true" />
                          )}
                        </span>
                      </button>

                      {terbuka && progresKelasTersinkron.tugas.length > 0 ? (
                        <ul
                          className="papan-anggota__rincian"
                          aria-label={`Rincian tugas ${anggota.name}`}
                        >
                          {progresKelasTersinkron.tugas.map((tugas) => {
                            const st = anggota.statuses[tugas.id] ?? "todo";
                            const sub = petaSubkelas.get(tugas.subclassId);
                            return (
                              <li key={tugas.id} className="papan-anggota__rincian-baris">
                                <span className="papan-anggota__rincian-judul">
                                  {sub ? (
                                    <span
                                      className="kelas-folder-dot kelas-pita--subkelas"
                                      style={gayaWarnaSubkelas(sub.color)}
                                      aria-hidden="true"
                                    />
                                  ) : null}
                                  <span>{tugas.title}</span>
                                </span>
                                <span
                                  className={cn(
                                    "papan-status",
                                    st === "done" && "papan-status--selesai",
                                    st === "doing" && "papan-status--jalan",
                                    st === "todo" && "papan-status--belum",
                                  )}
                                >
                                  {labelStatusPendek[st]}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="kelas-panel__catatan">Tidak ada anggota yang cocok dengan filter.</p>
            )}
          </section>
        </div>
      ) : null}

      <p className="kelas-catatan-kaki">
        {hak.terkunci
          ? "Kelas ini sudah diarsipkan. Status progres ditampilkan hanya-baca."
          : !hak.sudahAnggota
            ? "Mode inspeksi: hanya anggota kelas yang dapat memperbarui status pengerjaan tugas."
            : "Status progresmu tersimpan di server dan hanya bisa diubah oleh dirimu sendiri."}
      </p>

      {/* Dialog Tambah Tugas */}
      <Dialog
        terbuka={tambahTerbuka}
        saatTutup={() => setTambahTerbuka(false)}
        judul="Tambah tugas baru"
      >
        {tambahTerbuka ? (
          <FormTugas
            mode="buat"
            subkelasDikelola={subkelasDikelola}
            saatSelesai={(pesan) => {
              setTambahTerbuka(false);
              tampilkan(pesan, "sukses");
            }}
            saatBatal={() => setTambahTerbuka(false)}
          />
        ) : null}
      </Dialog>

      {/* Dialog Ubah Tugas & Pengingat */}
      <Dialog
        terbuka={Boolean(ubahTarget)}
        saatTutup={() => setUbahTarget(null)}
        judul="Ubah tugas & pengingat"
      >
        {ubahTarget ? (
          <FormTugas
            mode="ubah"
            awal={ubahTarget}
            subkelasDikelola={subkelasDikelola}
            saatSelesai={(pesan) => {
              setUbahTarget(null);
              tampilkan(pesan, "sukses");
            }}
            saatBatal={() => setUbahTarget(null)}
          />
        ) : null}
      </Dialog>

      {/* Dialog Konfirmasi Hapus Tugas */}
      <Dialog
        terbuka={Boolean(hapusTarget)}
        saatTutup={() => setHapusTarget(null)}
        judul="Hapus tugas?"
      >
        {hapusTarget ? (
          <div className="kelas-dialog-form">
            <p className="kelas-dialog-teks">
              Tugas <strong>{hapusTarget.title}</strong> ({hapusTarget.subclassName}) beserta
              seluruh jadwal pengingat dan catatan progres anggota akan dihapus permanen.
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
                onClick={() => void konfirmasiHapusTugas()}
              >
                Hapus tugas
              </TombolKertas>
            </div>
          </div>
        ) : null}
      </Dialog>

      <ToastRegion daftar={daftarToast} saatTutup={tutup} />
    </div>
  );
}

/**
 * Form bersama untuk Tambah (`POST`) dan Ubah (`GET` + `PATCH`) tugas,
 * lengkap dengan pengaturan jadwal pengingat otomatis (`reminderTimes`, maks 2).
 */
function FormTugas({
  mode,
  awal,
  subkelasDikelola,
  saatSelesai,
  saatBatal,
}: {
  mode: "buat" | "ubah";
  awal?: TugasItem;
  subkelasDikelola: SubkelasItem[];
  saatSelesai: (pesan: string) => void;
  saatBatal: () => void;
}) {
  const router = useRouter();

  const [subclassId, setSubclassId] = useState(awal?.subclassId ?? subkelasDikelola[0]?.id ?? "");
  const [waktuSekarangMs] = useState(() => Date.now());
  const [title, setTitle] = useState(awal?.title ?? "");
  const [description, setDescription] = useState(awal?.description ?? "");
  const [dueAtLokal, setDueAtLokal] = useState(awal ? keInputDatetimeLokal(awal.dueAt) : "");

  // Pengingat yang belum terkirim (dapat diedit, maks 2) & yang sudah terkirim (riwayat read-only)
  const [pengingatAwal, setPengingatAwal] = useState<string[]>([]);
  const [pengingat, setPengingat] = useState<string[]>([]);
  const [pengingatTerkirim, setPengingatTerkirim] = useState<AssignmentReminderDto[]>([]);
  const [memuatDetail, setMemuatDetail] = useState(mode === "ubah");
  const [galatMuatDetail, setGalatMuatDetail] = useState<string | null>(null);
  const [kustomLokal, setKustomLokal] = useState("");
  const [galatKustom, setGalatKustom] = useState<string | null>(null);
  const [infoPengingat, setInfoPengingat] = useState<{
    nada: "info" | "peringatan";
    teks: string;
  } | null>(null);

  const [menyimpan, setMenyimpan] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [salahJudul, setSalahJudul] = useState<string | null>(null);
  const [salahDeskripsi, setSalahDeskripsi] = useState<string | null>(null);
  const [salahDueAt, setSalahDueAt] = useState<string | null>(null);
  const [salahPengingat, setSalahPengingat] = useState<string | null>(null);

  // Pada mode ubah, ambil detail tugas dari `GET .../assignments/{id}` untuk memuat pengingatnya.
  useEffect(() => {
    if (mode !== "ubah" || !awal) return;
    let dibatalkan = false;

    async function muatDetail() {
      setMemuatDetail(true);
      setGalatMuatDetail(null);
      try {
        const { data } = await api<AssignmentDetailDto>(
          `/subclasses/${awal!.subclassId}/assignments/${awal!.id}`,
        );
        if (dibatalkan) return;

        const belumKirim = data.reminders.filter((r) => r.sentAt === null).map((r) => r.remindAt);
        const sudahKirim = data.reminders.filter((r) => r.sentAt !== null);

        setPengingatAwal(belumKirim);
        setPengingat(belumKirim);
        setPengingatTerkirim(sudahKirim);
      } catch (kesalahan) {
        if (dibatalkan) return;
        setGalatMuatDetail(
          kesalahan instanceof ApiError
            ? kesalahan.message
            : "Gagal memuat jadwal pengingat tugas.",
        );
      } finally {
        if (!dibatalkan) setMemuatDetail(false);
      }
    }

    void muatDetail();
    return () => {
      dibatalkan = true;
    };
  }, [awal, mode]);

  const judulRapi = title.trim();
  const deskripsiRapi = description.trim();
  const dueAtIso = dariInputDatetimeLokal(dueAtLokal);
  const dueMs = dueAtIso ? Date.parse(dueAtIso) : Number.NaN;

  // Evaluasi validitas tiap pengingat terhadap tenggat & waktu saat dialog dibuka
  const statusPengingat = pengingat.map((iso) => {
    const ms = Date.parse(iso);
    const melewatiTenggat = !Number.isNaN(dueMs) && detikDariIso(iso) >= detikDariIso(dueAtIso!);
    const sudahLewat = Number.isNaN(ms) || ms <= waktuSekarangMs;
    return { iso, melewatiTenggat, sudahLewat, valid: !melewatiTenggat && !sudahLewat };
  });
  const adaPengingatTidakValid = statusPengingat.some((p) => !p.valid);

  const dueBerubah =
    mode === "ubah" && awal && dueAtIso
      ? detikDariIso(dueAtIso) !== detikDariIso(awal.dueAt)
      : false;
  const pengingatBerubah =
    mode === "ubah" ? !samaDaftarPengingat(pengingat, pengingatAwal) : pengingat.length > 0;

  const adaPerubahanUbah =
    mode === "ubah" && awal
      ? judulRapi !== awal.title ||
        (deskripsiRapi === "" ? null : deskripsiRapi) !== awal.description ||
        dueBerubah ||
        pengingatBerubah
      : true;

  const bolehSimpan =
    !memuatDetail &&
    !galatMuatDetail &&
    Boolean(subclassId) &&
    judulRapi.length >= 1 &&
    judulRapi.length <= 150 &&
    deskripsiRapi.length <= 250 &&
    Boolean(dueAtIso) &&
    !adaPengingatTidakValid &&
    adaPerubahanUbah;

  function tambahWaktuPengingat(isoBaru: string, labelKonfirmasi?: string) {
    setGalatKustom(null);
    setSalahPengingat(null);
    const detikBaru = detikDariIso(isoBaru);
    if (pengingat.some((p) => detikDariIso(p) === detikBaru)) {
      setInfoPengingat({
        nada: "info",
        teks: "Jadwal pengingat pada waktu tersebut sudah ada di daftar.",
      });
      return;
    }
    if (pengingat.length >= 2) {
      setInfoPengingat({
        nada: "peringatan",
        teks: "Maksimal 2 jadwal pengingat sudah terisi. Hapus salah satu jadwal terlebih dahulu untuk mengganti.",
      });
      return;
    }
    setPengingat((lama) => [...lama, isoBaru].sort((a, b) => Date.parse(a) - Date.parse(b)));
    if (labelKonfirmasi) {
      setInfoPengingat({ nada: "info", teks: labelKonfirmasi });
    } else {
      setInfoPengingat(null);
    }
  }

  function hapusWaktuPengingat(iso: string) {
    setSalahPengingat(null);
    setGalatKustom(null);
    setInfoPengingat(null);
    setPengingat((lama) => lama.filter((item) => item !== iso));
  }

  function hitungPresetIso(offsetMs: number): string | null {
    if (Number.isNaN(dueMs)) return null;
    const targetMs = Math.floor((dueMs - offsetMs) / 60000) * 60000;
    if (targetMs <= waktuSekarangMs + 60_000) return null;
    return new Date(targetMs).toISOString();
  }

  function klikPreset(preset: (typeof PRESET_PENGINGAT)[number]) {
    setGalatKustom(null);
    setSalahPengingat(null);

    if (Number.isNaN(dueMs)) {
      setInfoPengingat({
        nada: "peringatan",
        teks: "Isi tanggal dan jam tenggat terlebih dahulu sebelum memilih preset pengingat.",
      });
      return;
    }

    const isoPreset = hitungPresetIso(preset.offsetMs);
    if (!isoPreset) {
      setInfoPengingat({
        nada: "peringatan",
        teks: `Pengingat ${preset.label} tidak dapat dipasang karena tenggat kurang dari ${preset.keterangan} lagi. Pilih preset yang lebih dekat atau gunakan waktu kustom.`,
      });
      return;
    }

    const sudahAda = pengingat.some((p) => detikDariIso(p) === detikDariIso(isoPreset));
    if (sudahAda) {
      hapusWaktuPengingat(isoPreset);
      setInfoPengingat({
        nada: "info",
        teks: `Pengingat ${preset.label} dilepas dari jadwal.`,
      });
      return;
    }

    tambahWaktuPengingat(
      isoPreset,
      `Pengingat ${preset.label} dijadwalkan pada ${formatTanggalJam(isoPreset)}.`,
    );
  }

  function terapkanPresetOtomatis() {
    setSalahPengingat(null);
    setGalatKustom(null);

    if (Number.isNaN(dueMs)) {
      setInfoPengingat({
        nada: "peringatan",
        teks: "Isi tanggal dan jam tenggat terlebih dahulu sebelum mengisi pengingat otomatis.",
      });
      return;
    }

    if (dueMs <= waktuSekarangMs) {
      setInfoPengingat({
        nada: "peringatan",
        teks: "Tenggat sudah lewat, jadi pengingat otomatis tidak bisa dijadwalkan.",
      });
      return;
    }

    const h3 = hitungPresetIso(PRESET_PENGINGAT[0].offsetMs);
    const h1 = hitungPresetIso(PRESET_PENGINGAT[1].offsetMs);
    const j3 = hitungPresetIso(PRESET_PENGINGAT[2].offsetMs);
    const j1 = hitungPresetIso(PRESET_PENGINGAT[3].offsetMs);

    if (h3 && h1) {
      setPengingat([h3, h1]);
      setInfoPengingat({
        nada: "info",
        teks: "Jadwal pengingat H-3 dan H-1 sebelum tenggat berhasil dipasang.",
      });
      return;
    }

    if (h1) {
      setPengingat([h1]);
      setInfoPengingat({
        nada: "peringatan",
        teks: "Tenggat kurang dari 3 hari lagi sehingga H-3 tidak tersedia. Hanya pengingat H-1 yang dipasang.",
      });
      return;
    }

    if (j3) {
      setPengingat([j3]);
      setInfoPengingat({
        nada: "peringatan",
        teks: "Tenggat kurang dari 24 jam lagi sehingga H-3 & H-1 tidak tersedia. Diganti otomatis ke 3 jam sebelum tenggat.",
      });
      return;
    }

    if (j1) {
      setPengingat([j1]);
      setInfoPengingat({
        nada: "peringatan",
        teks: "Tenggat kurang dari 3 jam lagi sehingga H-3 & H-1 tidak tersedia. Diganti otomatis ke 1 jam sebelum tenggat.",
      });
      return;
    }

    setInfoPengingat({
      nada: "peringatan",
      teks: "Tenggat terlalu dekat (kurang dari 1 jam lagi) untuk semua preset otomatis. Atur waktu kustom di bawah bila masih sempat.",
    });
  }

  function tambahKustom() {
    setInfoPengingat(null);
    const iso = dariInputDatetimeLokal(kustomLokal);
    if (!iso) {
      setGalatKustom("Pilih tanggal dan jam pengingat yang valid.");
      return;
    }
    if (Date.parse(iso) <= waktuSekarangMs) {
      setGalatKustom("Waktu pengingat harus di masa depan.");
      return;
    }
    if (dueAtIso && detikDariIso(iso) >= detikDariIso(dueAtIso)) {
      setGalatKustom("Waktu pengingat harus sebelum tenggat tugas.");
      return;
    }
    tambahWaktuPengingat(iso, `Pengingat kustom dijadwalkan pada ${formatTanggalJam(iso)}.`);
    setKustomLokal("");
  }

  async function simpan(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!bolehSimpan || !dueAtIso) return;

    setMenyimpan(true);
    setGalat(null);
    setSalahJudul(null);
    setSalahDeskripsi(null);
    setSalahDueAt(null);
    setSalahPengingat(null);

    try {
      if (mode === "buat") {
        const payload: Record<string, unknown> = {
          title: judulRapi,
          description: deskripsiRapi === "" ? null : deskripsiRapi,
          dueAt: dueAtIso,
        };
        if (pengingat.length > 0) {
          payload.reminderTimes = pengingat;
        }
        const { data } = await api<AssignmentDetailDto>(`/subclasses/${subclassId}/assignments`, {
          method: "POST",
          body: JSON.stringify(payload),
        });
        router.refresh();
        saatSelesai(
          data.reminders.length > 0
            ? `Tugas "${data.title}" ditambahkan dengan ${data.reminders.length} pengingat.`
            : `Tugas "${data.title}" ditambahkan.`,
        );
      } else if (awal) {
        const payload: Record<string, unknown> = {};
        if (judulRapi !== awal.title) payload.title = judulRapi;
        const deskripsiBaru = deskripsiRapi === "" ? null : deskripsiRapi;
        if (deskripsiBaru !== awal.description) payload.description = deskripsiBaru;
        if (dueBerubah) payload.dueAt = dueAtIso;
        // Sertakan `reminderTimes` bila pengingat diubah ATAU tenggat berubah
        // (syarat backend agar pengingat lama tidak tertinggal di belakang tenggat baru).
        if (pengingatBerubah || dueBerubah) {
          payload.reminderTimes = pengingat;
        }

        const { data } = await api<AssignmentDetailDto>(
          `/subclasses/${awal.subclassId}/assignments/${awal.id}`,
          {
            method: "PATCH",
            body: JSON.stringify(payload),
          },
        );
        router.refresh();
        saatSelesai(`Tugas "${data.title}" diperbarui.`);
      }
    } catch (kesalahan) {
      if (kesalahan instanceof ApiError) {
        const pJudul = pesanField(kesalahan.details, "title");
        const pDesk = pesanField(kesalahan.details, "description");
        const pDue = pesanField(kesalahan.details, "dueAt");
        const pRem = pesanField(kesalahan.details, "reminderTimes");
        if (pJudul) setSalahJudul(pJudul);
        if (pDesk) setSalahDeskripsi(pDesk);
        if (pDue) setSalahDueAt(pDue);
        if (pRem) setSalahPengingat(pRem);
        if (!pJudul && !pDesk && !pDue && !pRem) setGalat(kesalahan.message);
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
          <FieldLabel htmlFor="tugas-subkelas">Subkelas / Mata kuliah</FieldLabel>
          <FieldSelect
            id="tugas-subkelas"
            value={subclassId}
            onChange={(e) => setSubclassId(e.target.value)}
          >
            {subkelasDikelola.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.name}
              </option>
            ))}
          </FieldSelect>
        </Field>
      ) : awal ? (
        <div className="papan-form-subinfo">
          <span className="kelas-lencana kelas-lencana--netral">{awal.subclassName}</span>
          <span className="kelas-panel__catatan">
            Subkelas tidak dapat dipindah saat mengubah tugas.
          </span>
        </div>
      ) : null}

      <Field salah={Boolean(salahJudul)}>
        <FieldLabel htmlFor="tugas-judul">Judul tugas</FieldLabel>
        <FieldInput
          id="tugas-judul"
          value={title}
          maxLength={150}
          placeholder="Contoh: Praktikum 4 — Normalisasi Basis Data"
          autoFocus
          required
          onChange={(e) => setTitle(e.target.value)}
        />
        {salahJudul ? (
          <FieldError>{salahJudul}</FieldError>
        ) : (
          <FieldHint>{judulRapi.length}/150 karakter.</FieldHint>
        )}
      </Field>

      <Field salah={Boolean(salahDueAt)}>
        <FieldLabel htmlFor="tugas-tenggat">Tenggat pengumpulan</FieldLabel>
        <FieldInput
          id="tugas-tenggat"
          type="datetime-local"
          value={dueAtLokal}
          required
          onChange={(e) => {
            setDueAtLokal(e.target.value);
            setInfoPengingat(null);
            if (salahDueAt) setSalahDueAt(null);
          }}
        />
        {salahDueAt ? <FieldError>{salahDueAt}</FieldError> : null}
      </Field>

      <Field salah={Boolean(salahDeskripsi)}>
        <FieldLabel htmlFor="tugas-deskripsi">Deskripsi / Tautan (opsional)</FieldLabel>
        <FieldTextarea
          id="tugas-deskripsi"
          rows={2}
          maxLength={250}
          placeholder="Instruksi singkat atau tautan (Google Drive, Forms, GitHub, Figma)…"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        {adaTautan(description) ? (
          <div className="papan-form-pratinjau">
            <span className="kelas-panel__catatan">Pratinjau tautan:</span>
            <TeksDenganTautan teks={description} interaktif={false} />
          </div>
        ) : null}
        {salahDeskripsi ? (
          <FieldError>{salahDeskripsi}</FieldError>
        ) : (
          <FieldHint>{deskripsiRapi.length}/250 karakter.</FieldHint>
        )}
      </Field>

      {/* Pengaturan Pengingat (`reminderTimes`, maks 2) */}
      <Field salah={Boolean(salahPengingat || adaPengingatTidakValid)}>
        <div className="papan-pengingat__kepala">
          <FieldLabel>
            <BellRing size={13} aria-hidden="true" /> Pengingat otomatis (maks 2 jadwal)
          </FieldLabel>
          {!memuatDetail ? (
            <button type="button" className="kelas-warna-acak" onClick={terapkanPresetOtomatis}>
              <Sparkles size={12} aria-hidden="true" />
              Isi H-3 & H-1
            </button>
          ) : null}
        </div>

        {memuatDetail ? (
          <p className="kelas-panel__catatan">Memuat jadwal pengingat…</p>
        ) : galatMuatDetail ? (
          <FieldError>{galatMuatDetail}</FieldError>
        ) : (
          <div className="papan-pengingat">
            {/* Preset cepat — tetap dapat diklik agar selalu memberi respon jelas saat tenggat terlalu dekat */}
            <div className="papan-pengingat__preset" role="group" aria-label="Preset pengingat">
              {PRESET_PENGINGAT.map((preset) => {
                const isoPreset = hitungPresetIso(preset.offsetMs);
                const sudahAda =
                  isoPreset !== null &&
                  pengingat.some((p) => detikDariIso(p) === detikDariIso(isoPreset));
                const penuh = !sudahAda && pengingat.length >= 2;
                const tidakTersedia = isoPreset === null || penuh;

                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={cn(
                      "kelas-filter__chip kelas-filter__chip--padat",
                      sudahAda && "is-active",
                      tidakTersedia && "papan-pengingat__chip--terbatas",
                    )}
                    aria-pressed={sudahAda}
                    aria-disabled={tidakTersedia}
                    title={
                      !dueAtIso
                        ? "Isi tenggat pengumpulan terlebih dahulu"
                        : isoPreset === null
                          ? `Tenggat kurang dari ${preset.keterangan} lagi`
                          : penuh
                            ? "Maksimal 2 pengingat sudah terisi"
                            : `Pasang pengingat ${preset.label}`
                    }
                    onClick={() => klikPreset(preset)}
                  >
                    <Bell size={12} aria-hidden="true" />
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {infoPengingat ? (
              <p
                role="status"
                aria-live="polite"
                className={cn(
                  "papan-pengingat__pesan",
                  infoPengingat.nada === "peringatan" && "is-peringatan",
                )}
              >
                {infoPengingat.teks}
              </p>
            ) : null}

            {/* Daftar pengingat aktif */}
            {statusPengingat.length > 0 ? (
              <ul className="papan-pengingat__daftar" aria-label="Jadwal pengingat terpilih">
                {statusPengingat.map((item) => (
                  <li
                    key={item.iso}
                    className={cn("papan-pengingat__item", !item.valid && "is-invalid")}
                  >
                    <Clock size={13} aria-hidden="true" />
                    <span>{formatTanggalJam(item.iso)}</span>
                    {!item.valid ? (
                      <span className="papan-pengingat__peringatan">
                        {item.melewatiTenggat ? "Melebihi tenggat" : "Sudah lewat"}
                      </span>
                    ) : null}
                    <button
                      type="button"
                      className="papan-pengingat__hapus"
                      aria-label={`Hapus pengingat ${formatTanggalJam(item.iso)}`}
                      onClick={() => hapusWaktuPengingat(item.iso)}
                    >
                      <X size={12} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="kelas-panel__catatan">
                Belum ada pengingat terjadwal. Pilih preset di atas atau atur waktu kustom di bawah.
              </p>
            )}

            {/* Input waktu kustom */}
            {pengingat.length < 2 ? (
              <div className="papan-pengingat__kustom">
                <label className="sr-only" htmlFor="pengingat-kustom">
                  Waktu pengingat kustom
                </label>
                <input
                  id="pengingat-kustom"
                  type="datetime-local"
                  className="kelas-input"
                  value={kustomLokal}
                  onChange={(e) => {
                    setKustomLokal(e.target.value);
                    if (galatKustom) setGalatKustom(null);
                  }}
                />
                <TombolKertas
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={!kustomLokal}
                  onClick={tambahKustom}
                >
                  <Plus size={13} aria-hidden="true" />
                  Tambah
                </TombolKertas>
              </div>
            ) : null}

            {/* Riwayat pengingat yang sudah terkirim (read-only) */}
            {pengingatTerkirim.length > 0 ? (
              <div className="papan-pengingat__riwayat">
                <span className="kelas-panel__catatan">Sudah terkirim:</span>
                <ul>
                  {pengingatTerkirim.map((r) => (
                    <li key={r.id}>
                      {formatTanggalJam(r.remindAt)} (terkirim{" "}
                      {r.sentAt ? formatTanggalJam(r.sentAt) : "—"})
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        )}

        {galatKustom ? <FieldError>{galatKustom}</FieldError> : null}
        {salahPengingat ? (
          <FieldError>{salahPengingat}</FieldError>
        ) : adaPengingatTidakValid ? (
          <FieldError>
            Ada jadwal pengingat yang sudah lewat atau melebihi tenggat baru. Hapus atau klik
            &ldquo;Isi H-3 &amp; H-1&rdquo;.
          </FieldError>
        ) : (
          <FieldHint>Setiap pengingat harus di masa depan dan sebelum tenggat tugas.</FieldHint>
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
          sedangMemproses={menyimpan}
          disabled={!bolehSimpan}
        >
          {mode === "buat" ? "Simpan tugas" : "Simpan perubahan"}
        </TombolKertas>
      </div>
    </form>
  );
}
