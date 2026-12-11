import { MemuatKlass } from "@/components/shared/memuat-klass";

/**
 * Rangka kelas yang tampil selagi `params` dan data kelas dimuat.
 * Navbar aplikasi sudah terpasang stabil di `(app)/layout.tsx`.
 */
export function RangkaKelasMemuat() {
  return (
    <div className="kelas-page" aria-busy="true">
      <main className="kelas-main">
        <div className="kelas-main__inner container">
          <MemuatKlass
            label="Memuat ruang kelas…"
            catatan="Menyiapkan jadwal, materi, tugas, dan anggota kelas."
            penuh
          />
        </div>
      </main>
    </div>
  );
}
