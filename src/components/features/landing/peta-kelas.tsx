import { ArrowUpRight } from "lucide-react";

import { TautanTombolKertas } from "@/components/shared/tombol-kertas";

import { KepalaBab } from "./bab";
import { FolderKelas, type KelasPilihan } from "./folder-kelas";

/**
 * Pita "Jelajahi semua kelas": satu bidang meja kerja selebar layar dengan
 * tab map di tepi atas. Tiga map kelas berbeda warna duduk sebaris dalam
 * keadaan terbuka sehingga materi, tugas, dan jadwal langsung terlihat.
 */
export function PetaKelas({
  kelas,
  sudahMasuk = false,
}: {
  kelas: KelasPilihan[];
  sudahMasuk?: boolean;
}) {
  const tujuanKelas = sudahMasuk ? "/classes" : "/login?next=%2Fclasses";

  return (
    <section className="section section--rapat peta-kelas" id="explore">
      <div className="peta-kelas__tab" aria-hidden="true">
        {kelas.length} contoh map kelas
      </div>

      <div className="section__inner">
        <KepalaBab
          nomor="04"
          label="Kelas"
          judul={
            <>
              Semua Materi.
              <br />
              <span className="sorot">Ada di dalam Klass.</span>
            </>
          }
        />

        <div className="peta-kelas__baris">
          <p className="peta-kelas__petunjuk">
            <span aria-hidden="true">↳</span> pilih berkas atau buka map untuk mulai
          </p>
        </div>

        <ul className="peta-kelas__grid">
          {kelas.map((item) => (
            <FolderKelas
              key={`${item.kode}-${item.judul}`}
              kelas={{
                ...item,
                href: tujuanKelas,
                berkas: item.berkas.map((b) => ({ ...b, href: tujuanKelas })),
              }}
              tujuanDefault={tujuanKelas}
            />
          ))}
        </ul>

        <div className="peta-kelas__kaki">
          <p>Ada ruang untuk kelasmu.</p>
          <TautanTombolKertas href={tujuanKelas} variant="primary">
            {sudahMasuk ? "Jelajahi & ajukan kelas" : "Ajukan kelas baru"}
            <ArrowUpRight size={16} strokeWidth={2.2} aria-hidden="true" />
          </TautanTombolKertas>
        </div>
      </div>
    </section>
  );
}
