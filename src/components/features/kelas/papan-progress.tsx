"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  Circle,
  CircleDot,
  GripVertical,
  Plus,
  Trash2,
  X,
} from "lucide-react";

import { FieldError } from "@/components/shared/form";
import { TeksDenganTautan } from "@/components/shared/tautan-ringkas";
import { ToastRegion, useToast } from "@/components/shared/toast";
import { TombolKertas } from "@/components/shared/tombol-kertas";
import { api, ApiError } from "@/lib/api-client";
import { bolehKelolaSubkelas, type AksesKelas } from "@/lib/akses-kelas";
import { cn } from "@/lib/utils";
import type { AssignmentDetailDto } from "@/types/api/assignment";

import { pesanField } from "./bantuan";
import type { StatusTugas, SubkelasItem, TugasItem } from "./tipe";

const kolom: { id: StatusTugas; judul: string }[] = [
  { id: "todo", judul: "Belum mulai" },
  { id: "doing", judul: "Sedang dikerjakan" },
  { id: "done", judul: "Selesai" },
];

/**
 * Papan progress tugas kelas.
 *
 * Daftar tugas diambil dari backend (`GET /api/v1/classes/{classId}/assignments`),
 * dan admin/PJ subkelas bisa menambah (`POST /subclasses/{subclassId}/assignments`)
 * serta menghapus tugas (`DELETE /subclasses/{subclassId}/assignments/{assignmentId}`).
 *
 * Status pengerjaan pribadi (`todo` / `doing` / `done`) masih disimpan lokal di
 * `useState` sampai endpoint progress per anggota tersedia di backend.
 */
export function PapanProgress({
  tugasAwal,
  subkelas,
  akses,
  namaSaya,
}: {
  tugasAwal: TugasItem[];
  subkelas: SubkelasItem[];
  akses: AksesKelas;
  namaSaya: string;
}) {
  const router = useRouter();
  const { daftar: daftarToast, tampilkan, tutup } = useToast();

  const subkelasDikelola = useMemo(
    () => subkelas.filter((item) => bolehKelolaSubkelas(akses, item.id)),
    [akses, subkelas],
  );

  const [statusSaya, setStatusSaya] = useState<Record<string, StatusTugas>>({});
  const [formTerbuka, setFormTerbuka] = useState(false);
  const [judulBaru, setJudulBaru] = useState("");
  const [deskripsiBaru, setDeskripsiBaru] = useState("");
  const [subkelasBaru, setSubkelasBaru] = useState(subkelasDikelola[0]?.id ?? "");
  const [dueAtBaru, setDueAtBaru] = useState("");
  const [menyimpan, setMenyimpan] = useState(false);
  const [menghapusId, setMenghapusId] = useState<string | null>(null);
  const [galatForm, setGalatForm] = useState<string | null>(null);
  const [seretId, setSeretId] = useState<string | null>(null);
  const [kolomHover, setKolomHover] = useState<StatusTugas | null>(null);

  const jumlah = useMemo(() => {
    return {
      todo: tugasAwal.filter((item) => (statusSaya[item.id] ?? "todo") === "todo").length,
      doing: tugasAwal.filter((item) => statusSaya[item.id] === "doing").length,
      done: tugasAwal.filter((item) => statusSaya[item.id] === "done").length,
    };
  }, [statusSaya, tugasAwal]);

  const persenSaya =
    tugasAwal.length === 0 ? 0 : Math.round((jumlah.done / tugasAwal.length) * 100);

  function ubahStatus(tugasId: string, status: StatusTugas) {
    setStatusSaya((lama) => ({ ...lama, [tugasId]: status }));
  }

  async function tambahTugas(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const judul = judulBaru.trim();
    const targetSubId = subkelasBaru || subkelasDikelola[0]?.id;
    if (!judul || !targetSubId || !dueAtBaru) return;

    const tanggal = new Date(dueAtBaru);
    if (Number.isNaN(tanggal.getTime())) {
      setGalatForm("Tanggal tenggat tidak valid.");
      return;
    }

    setMenyimpan(true);
    setGalatForm(null);

    try {
      const { data } = await api<AssignmentDetailDto>(`/subclasses/${targetSubId}/assignments`, {
        method: "POST",
        body: JSON.stringify({
          title: judul,
          description: deskripsiBaru.trim() === "" ? null : deskripsiBaru.trim(),
          dueAt: tanggal.toISOString(),
        }),
      });
      setJudulBaru("");
      setDeskripsiBaru("");
      setDueAtBaru("");
      setFormTerbuka(false);
      router.refresh();
      tampilkan(`Tugas "${data.title}" ditambahkan.`, "sukses");
    } catch (kesalahan) {
      if (kesalahan instanceof ApiError) {
        const pesanDetail =
          pesanField(kesalahan.details, "title") ??
          pesanField(kesalahan.details, "dueAt") ??
          pesanField(kesalahan.details, "description");
        setGalatForm(pesanDetail ?? kesalahan.message);
      } else {
        setGalatForm("Tidak bisa menghubungi server. Coba lagi.");
      }
    } finally {
      setMenyimpan(false);
    }
  }

  async function hapusTugas(item: TugasItem) {
    setMenghapusId(item.id);
    try {
      await api<null>(`/subclasses/${item.subclassId}/assignments/${item.id}`, {
        method: "DELETE",
      });
      router.refresh();
      tampilkan(`Tugas "${item.title}" dihapus.`, "sukses");
    } catch (kesalahan) {
      tampilkan(
        kesalahan instanceof ApiError ? kesalahan.message : "Gagal menghapus tugas.",
        "error",
      );
    } finally {
      setMenghapusId(null);
    }
  }

  function jatuhkan(e: React.DragEvent<HTMLDivElement>, status: StatusTugas) {
    e.preventDefault();
    const id = seretId ?? e.dataTransfer.getData("text/plain");
    if (id) ubahStatus(id, status);
    setSeretId(null);
    setKolomHover(null);
  }

  return (
    <div className="papan">
      <div className="papan__ringkas">
        <div className="papan__ringkas-utama">
          <span className="papan__ringkas-label">Progres sesi ini</span>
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

      {subkelasDikelola.length > 0 ? (
        <div className="papan__toolbar">
          <span className="kelas-panel__catatan">
            Admin kelas & PJ subkelas bisa menambah atau menghapus tugas.
          </span>
          <TombolKertas
            variant={formTerbuka ? "secondary" : "primary"}
            size="sm"
            onClick={() => {
              setGalatForm(null);
              setFormTerbuka((nilai) => !nilai);
            }}
            aria-expanded={formTerbuka}
            aria-controls="form-tugas-baru"
          >
            {formTerbuka ? (
              <>
                <X size={15} aria-hidden="true" />
                Tutup
              </>
            ) : (
              <>
                <Plus size={15} aria-hidden="true" />
                Tambah tugas
              </>
            )}
          </TombolKertas>
        </div>
      ) : null}

      <div className="papan__kolom-grid" role="region" aria-label="Papan progress saya">
        {kolom.map((item) => {
          const daftar = tugasAwal.filter(
            (tugasItem) => (statusSaya[tugasItem.id] ?? "todo") === item.id,
          );

          return (
            <section key={item.id} className="papan-kolom" aria-labelledby={`kolom-${item.id}`}>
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
                className={cn("papan-kolom__isi", kolomHover === item.id && "is-drag-over")}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (kolomHover !== item.id) setKolomHover(item.id);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) setKolomHover(null);
                }}
                onDrop={(e) => jatuhkan(e, item.id)}
              >
                {item.id === "todo" && formTerbuka && subkelasDikelola.length > 0 ? (
                  <form id="form-tugas-baru" className="papan-form" onSubmit={tambahTugas}>
                    <h3 className="papan-form__judul">Tugas baru</h3>

                    <label className="papan-form__label" htmlFor="judul-tugas-baru">
                      Judul tugas
                    </label>
                    <input
                      id="judul-tugas-baru"
                      className="kelas-input"
                      value={judulBaru}
                      maxLength={150}
                      onChange={(e) => setJudulBaru(e.target.value)}
                      placeholder="Misalnya: Ringkasan bab 5"
                      required
                      autoFocus
                    />

                    <label className="papan-form__label" htmlFor="mapel-tugas-baru">
                      Subkelas
                    </label>
                    <select
                      id="mapel-tugas-baru"
                      className="kelas-pilih"
                      value={subkelasBaru || subkelasDikelola[0]?.id || ""}
                      onChange={(e) => setSubkelasBaru(e.target.value)}
                    >
                      {subkelasDikelola.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {sub.name}
                        </option>
                      ))}
                    </select>

                    <label className="papan-form__label" htmlFor="deadline-tugas-baru">
                      Tenggat
                    </label>
                    <input
                      id="deadline-tugas-baru"
                      type="datetime-local"
                      className="kelas-input"
                      value={dueAtBaru}
                      onChange={(e) => setDueAtBaru(e.target.value)}
                      required
                    />

                    <label className="papan-form__label" htmlFor="deskripsi-tugas-baru">
                      Deskripsi / Tautan (opsional, maks 250 karakter)
                    </label>
                    <input
                      id="deskripsi-tugas-baru"
                      className="kelas-input"
                      maxLength={250}
                      value={deskripsiBaru}
                      onChange={(e) => setDeskripsiBaru(e.target.value)}
                      placeholder="Catatan singkat atau tautan (Drive, Forms, GitHub)…"
                    />

                    {galatForm ? <FieldError>{galatForm}</FieldError> : null}

                    <div className="papan-form__aksi">
                      <TombolKertas type="submit" size="sm" sedangMemproses={menyimpan}>
                        Simpan tugas
                      </TombolKertas>
                      <button
                        type="button"
                        className="kelas-tombol-teks"
                        onClick={() => setFormTerbuka(false)}
                      >
                        Batal
                      </button>
                    </div>
                  </form>
                ) : null}

                {daftar.map((itemTugas) => {
                  const status = statusSaya[itemTugas.id] ?? "todo";
                  const bolehHapus = bolehKelolaSubkelas(akses, itemTugas.subclassId);

                  return (
                    <article
                      key={itemTugas.id}
                      className={cn("papan-kartu", seretId === itemTugas.id && "is-dragging")}
                      draggable
                      onDragStart={(e) => {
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
                        <span className="kelas-lencana kelas-lencana--lembut">
                          {itemTugas.subclassName}
                        </span>
                        {bolehHapus ? (
                          <button
                            type="button"
                            className="kelas-ikon-tombol kelas-ikon-tombol--bahaya"
                            disabled={menghapusId === itemTugas.id}
                            onClick={() => void hapusTugas(itemTugas)}
                            aria-label={`Hapus tugas ${itemTugas.title}`}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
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
                          onChange={(e) =>
                            ubahStatus(itemTugas.id, e.target.value as StatusTugas)
                          }
                        >
                          {kolom.map((pilihan) => (
                            <option key={pilihan.id} value={pilihan.id}>
                              {pilihan.judul}
                            </option>
                          ))}
                        </select>
                        <span className="papan-kartu__pegangan" aria-hidden="true">
                          <GripVertical size={15} />
                        </span>
                      </div>
                    </article>
                  );
                })}

                {daftar.length === 0 && !(item.id === "todo" && formTerbuka) ? (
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

      <p className="kelas-catatan-kaki">
        Daftar tugas tersimpan di server. Perubahan status pribadi (Belum mulai / Dikerjakan /
        Selesai) masih bersifat sementara selama halaman terbuka sampai endpoint progress per
        anggota tersedia.
      </p>

      <ToastRegion daftar={daftarToast} saatTutup={tutup} />
    </div>
  );
}
