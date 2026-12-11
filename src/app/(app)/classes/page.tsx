import type { Metadata } from "next";
import { Suspense } from "react";
import { Archive, BookOpen, Users } from "lucide-react";

import { DaftarKelas } from "@/components/features/kelas/daftar-kelas";
import { warnaDariId } from "@/components/features/kelas/bantuan";
import type { KelasSayaItem } from "@/components/features/kelas/tipe";
import { KartuUndanganAdminSaya } from "@/components/features/meja/aksi-meja";
import { MemuatKlass } from "@/components/shared/memuat-klass";
import { listMyAdminInvites } from "@/server/controllers/admin-invite";
import { listListedClasses, listMyClasses } from "@/server/controllers/class";
import { forPage } from "@/server/permissions";

export const metadata: Metadata = {
  title: "Kelas saya",
  description:
    "Daftar kelas yang diikuti, pencarian kelas terdaftar, dan gabung lewat kode undangan.",
};

/**
 * Daftar kelas — `/classes`.
 *
 * Pengambilan daftar kelas saya (`listMyClasses`) dan kelas terdaftar awal
 * (`listListedClasses`) dilakukan di Server Component di dalam `<Suspense>`
 * melalui `forPage()`, lalu diteruskan sebagai props ke Client Component.
 */
export default function HalamanDaftarKelas() {
  return (
    <div className="kelas-page kelas-aksen--kuning">
      <main className="kelas-daftar-halaman">
        <div className="container">
          <Suspense fallback={<DaftarKelasMemuat />}>
            <IsiDaftarKelas />
          </Suspense>
        </div>
      </main>
    </div>
  );
}

async function IsiDaftarKelas() {
  const [hasilSaya, hasilTerdaftar, hasilUndangan] = await forPage(() =>
    Promise.all([
      listMyClasses(new URLSearchParams({ limit: "100" })),
      listListedClasses(new URLSearchParams({ limit: "30" })),
      listMyAdminInvites(new URLSearchParams({ limit: "20" })),
    ]),
  );

  const kelasSaya: KelasSayaItem[] = hasilSaya.items.map((item) => ({
    ...item,
    warna: warnaDariId(item.id),
  }));

  const jumlahAktif = kelasSaya.filter((item) => item.status === "active").length;
  const jumlahArsip = kelasSaya.filter((item) => item.status === "archived").length;

  return (
    <>
      <header className="kelas-daftar-hero">
        <div className="kelas-daftar-hero__utama">
          <p className="kelas-eyebrow">Ruang belajar</p>
          <h1 className="kelas-daftar-hero__judul">Kelas saya</h1>
          <p className="kelas-daftar-hero__deskripsi">
            Semua kelas yang kamu ikuti ada di satu tempat. Buka kelas untuk melihat jadwal, materi,
            tugas, dan daftar anggota.
          </p>
          <p className="kelas-daftar-hero__catatan">
            Belum menemukan kelasmu? Gabung memakai kode undangan atau cari di tab kelas terdaftar.
          </p>
        </div>

        <dl className="kelas-daftar-stat">
          <div>
            <dt>
              <Users size={15} aria-hidden="true" />
              Kelas diikuti
            </dt>
            <dd>{hasilSaya.meta.total}</dd>
          </div>
          <div>
            <dt>
              <BookOpen size={15} aria-hidden="true" />
              Kelas aktif
            </dt>
            <dd>{jumlahAktif}</dd>
          </div>
          <div>
            <dt>
              <Archive size={15} aria-hidden="true" />
              Diarsipkan
            </dt>
            <dd>{jumlahArsip}</dd>
          </div>
        </dl>
      </header>

      <KartuUndanganAdminSaya undangan={hasilUndangan.items} />

      <DaftarKelas
        kelas={kelasSaya}
        kelasTerdaftarAwal={hasilTerdaftar.items}
        totalTerdaftarAwal={hasilTerdaftar.meta.total}
      />
    </>
  );
}

function DaftarKelasMemuat() {
  return (
    <MemuatKlass
      label="Memuat daftar kelas…"
      catatan="Mengambil kelas yang kamu ikuti dan kelas terdaftar."
      penuh
    />
  );
}
