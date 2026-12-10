import Link from "next/link";
import { AlertCircle, ChevronRight, Clock, ListChecks } from "lucide-react";

import { ChipTautan, TeksDenganTautan } from "@/components/shared/tautan-ringkas";
import type { AksesKelas } from "@/lib/akses-kelas";
import { cn } from "@/lib/utils";
import type { ScheduleOccurrenceDto } from "@/types/api/schedule";

import { gayaWarnaSubkelas } from "./bantuan";
import { IkonMateri, labelJenisMateri } from "./ikon-materi";
import { KalenderKelas } from "./kalender-kelas";
import { KelolaSubkelas } from "./kelola-subkelas";
import type { AnggotaItem, KelasInfo, MateriItem, SubkelasItem, TugasItem } from "./tipe";

const SATU_HARI_MS = 24 * 60 * 60 * 1000;
const TUJUH_HARI_MS = 7 * SATU_HARI_MS;

type StatusTenggat = {
  label: string;
  nada: "bahaya" | "kuning" | "biru" | "netral";
};

function statusTenggatTugas(dueAt: string, sekarangMs: number): StatusTenggat {
  const dueMs = Date.parse(dueAt);
  if (Number.isNaN(dueMs)) return { label: "Terjadwal", nada: "netral" };

  const selisihMs = dueMs - sekarangMs;
  if (selisihMs < 0) {
    return { label: "Terlewat", nada: "bahaya" };
  }

  const sisaHari = Math.floor(selisihMs / SATU_HARI_MS);
  if (sisaHari === 0) {
    return { label: "Hari ini", nada: "kuning" };
  }
  if (sisaHari === 1) {
    return { label: "Besok", nada: "kuning" };
  }
  if (sisaHari <= 7) {
    return { label: `${sisaHari} hari lagi`, nada: "biru" };
  }

  return { label: `${sisaHari} hari lagi`, nada: "netral" };
}

/**
 * Ringkasan kelas — fokus pada 3 prioritas utama:
 * 1. Kalender pemilih tanggal (1/4 kiri, sorotan minggu ini) + jadwal & catatan hari terpilih (3/4 kanan).
 * 2. Tugas minggu ini & Materi terbaru (sebaris 2x1).
 * 3. Subkelas / Mata kuliah.
 */
export function RingkasanKelas({
  kelas,
  akses,
  subkelas,
  materi,
  pertemuanAwal,
  rentangKalenderAwal,
  anggota,
  tugas,
  sekarangMs,
}: {
  kelas: KelasInfo;
  akses: AksesKelas;
  subkelas: SubkelasItem[];
  materi: MateriItem[];
  pertemuanAwal: ScheduleOccurrenceDto[];
  rentangKalenderAwal: { from: string; to: string };
  anggota: AnggotaItem[];
  tugas: TugasItem[];
  sekarangMs: number;
}) {
  const batasMingguMs = sekarangMs + TUJUH_HARI_MS;

  const tugasTerurut = [...tugas].sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));

  // Tugas minggu ini: tenggat dalam 7 hari ke depan + yang baru terlewat (<= 7 hari lalu)
  const batasLewatMs = sekarangMs - TUJUH_HARI_MS;
  const tugasMingguIni = tugasTerurut.filter((item) => {
    const dueMs = Date.parse(item.dueAt);
    return !Number.isNaN(dueMs) && dueMs >= batasLewatMs && dueMs <= batasMingguMs;
  });

  const tugasMendatang = tugasTerurut
    .filter((item) => {
      const dueMs = Date.parse(item.dueAt);
      return !Number.isNaN(dueMs) && dueMs > batasMingguMs;
    })
    .slice(0, 3);

  const materiBaru = materi.slice(0, 5);

  return (
    <div className="kelas-ringkasan">
      {/* 1. Kalender 1/4 kiri + Jadwal & Catatan 3/4 kanan */}
      <KalenderKelas
        classId={kelas.id}
        pertemuanAwal={pertemuanAwal}
        rentangKalenderAwal={rentangKalenderAwal}
        subkelas={subkelas}
        tugas={tugas}
        sekarangMs={sekarangMs}
      />

      {/* 2. Tugas Minggu Ini & Materi Terbaru (sebaris 2x1) */}
      <section className="kelas-panel kelas-span-6" aria-labelledby="judul-tugas-minggu">
        <div className="kelas-panel__kepala">
          <div className="kelas-panel__judul-grup">
            <h2 id="judul-tugas-minggu" className="kelas-panel__judul">
              <ListChecks size={18} aria-hidden="true" />
              Tugas minggu ini
            </h2>
            <span
              className={cn(
                "kelas-lencana",
                tugasMingguIni.length > 0 ? "kelas-lencana--baru" : "kelas-lencana--netral",
              )}
            >
              {tugasMingguIni.length} tenggat
            </span>
          </div>
          <Link className="kelas-tautan-kecil" href={`/classes/${kelas.id}/progress`}>
            Papan progress
          </Link>
        </div>

        {tugasMingguIni.length > 0 ? (
          <ul className="kelas-tenggat-daftar">
            {tugasMingguIni.map((item) => {
              const st = statusTenggatTugas(item.dueAt, sekarangMs);

              return (
                <li key={item.id}>
                  <Link
                    href={`/classes/${kelas.id}/progress`}
                    className={cn(
                      "kelas-tenggat-baris",
                      st.nada === "bahaya" && "is-bahaya",
                      st.nada === "kuning" && "is-segera",
                    )}
                  >
                    <div className="kelas-tenggat-baris__utama">
                      <div className="kelas-tenggat-baris__atas">
                        <span className="kelas-lencana kelas-lencana--netral">
                          {item.subclassName}
                        </span>
                        <span
                          className={cn(
                            "kelas-lencana",
                            st.nada === "bahaya" && "kelas-lencana--bahaya",
                            st.nada === "kuning" && "kelas-lencana--kuning",
                            st.nada === "biru" && "kelas-lencana--biru",
                            st.nada === "netral" && "kelas-lencana--netral",
                          )}
                        >
                          {st.nada === "bahaya" ? (
                            <AlertCircle size={11} aria-hidden="true" />
                          ) : (
                            <Clock size={11} aria-hidden="true" />
                          )}
                          {st.label}
                        </span>
                      </div>
                      <p className="kelas-tenggat-baris__judul">{item.title}</p>
                      {item.description ? (
                        <p className="kelas-tenggat-baris__ket">
                          <TeksDenganTautan teks={item.description} interaktif={false} />
                        </p>
                      ) : null}
                    </div>

                    <div className="kelas-tenggat-baris__sisi">
                      <span className="kelas-tenggat-baris__label">Tenggat</span>
                      <strong className="kelas-tenggat-baris__waktu">{item.deadline}</strong>
                    </div>

                    <ChevronRight
                      size={16}
                      aria-hidden="true"
                      className="kelas-materi-baris__panah"
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="kelas-kosong kelas-kosong--kecil">
            <ListChecks size={20} aria-hidden="true" />
            <p>
              {tugas.length === 0
                ? "Belum ada tugas yang dibuat di kelas ini."
                : "Tidak ada tugas dengan tenggat dalam 7 hari ke depan."}
            </p>
            {tugasMendatang.length > 0 ? (
              <ul className="kelas-tenggat-mendatang" aria-label="Tugas mendatang">
                {tugasMendatang.map((item) => (
                  <li key={item.id}>
                    <Link href={`/classes/${kelas.id}/progress`}>
                      <strong>{item.title}</strong> ({item.subclassName}) — {item.deadline}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        )}
      </section>

      <section className="kelas-panel kelas-span-6" aria-labelledby="judul-materi-baru">
        <div className="kelas-panel__kepala">
          <h2 id="judul-materi-baru" className="kelas-panel__judul">
            <IkonMateri jenis="tautan" size={18} />
            Materi terbaru
          </h2>
          <Link className="kelas-tautan-kecil" href={`/classes/${kelas.id}/materials`}>
            Semua materi
          </Link>
        </div>

        {materiBaru.length > 0 ? (
          <ul className="kelas-materi-daftar">
            {materiBaru.map((item) => (
              <li key={item.id}>
                <Link
                  className="kelas-materi-baris"
                  href={`/classes/${kelas.id}/materials/${item.id}`}
                >
                  <span
                    className="kelas-materi-ikon kelas-pita--subkelas"
                    style={gayaWarnaSubkelas(item.color)}
                  >
                    <IkonMateri jenis={item.jenis} size={18} />
                  </span>
                  <span className="kelas-materi-baris__teks">
                    <span className="kelas-materi-baris__judul">
                      {item.title}
                      {item.baru ? (
                        <span className="kelas-lencana kelas-lencana--baru">Baru</span>
                      ) : null}
                    </span>
                    <span className="kelas-materi-baris__meta">
                      {item.subclassName} · {labelJenisMateri[item.jenis]} · {item.tanggal}
                    </span>
                    {!item.fotoUrl && item.linkUrl ? (
                      <span className="kelas-materi-baris__chip">
                        <ChipTautan url={item.linkUrl} />
                      </span>
                    ) : null}
                  </span>
                  <ChevronRight
                    size={16}
                    aria-hidden="true"
                    className="kelas-materi-baris__panah"
                  />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="kelas-kosong kelas-kosong--kecil">
            <p>Belum ada materi yang diunggah di kelas ini.</p>
            <Link className="btn btn--secondary btn--sm" href={`/classes/${kelas.id}/materials`}>
              Buka halaman materi
            </Link>
          </div>
        )}
      </section>

      {/* 3. Subkelas / Mata Kuliah */}
      <KelolaSubkelas
        classId={kelas.id}
        subkelas={subkelas}
        anggota={anggota}
        akses={akses}
        modeKelola={false}
        className="kelas-span-12"
      />
    </div>
  );
}
