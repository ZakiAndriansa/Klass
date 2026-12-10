import { Suspense } from "react";

import { NavbarAplikasi } from "@/components/features/navigasi/navbar-aplikasi";
import { getMySession } from "@/server/controllers/session";

/**
 * Layout halaman setelah login.
 *
 * Membungkus isi dengan `.ds` supaya gaya kertas design system Klass berlaku,
 * dan memasang `NavbarAplikasi` sekali saja di tingkat layout agar navbar
 * (tab global, tombol `+ Gabung / Ajukan`, dan chip profil) tetap stabil tanpa
 * ikut menghilang atau bergeser saat pengguna berpindah halaman.
 *
 * Pemeriksaan login TIDAK ditaruh di sini. Next.js merender layout dan halaman
 * secara terpisah, jadi layout tidak bisa menahan isi halaman. Penjagaannya dua lapis:
 *
 * 1. `src/proxy.ts` memindahkan pengunjung tanpa cookie sesi ke `/login`.
 * 2. Halaman yang mengambil data memanggil controller lewat `forPage()`
 *    (`@/server/permissions`). Controller memeriksa sesi dan peran; bila ditolak,
 *    pengguna dipindahkan ke `/login`, halaman 404, atau `/forbidden`.
 */
export default function LayoutApp({ children }: { children: React.ReactNode }) {
  return (
    <div className="ds ds-kolom">
      <Suspense fallback={<NavbarAplikasi memuat />}>
        <NavbarSesiAplikasi />
      </Suspense>
      {children}
    </div>
  );
}

async function NavbarSesiAplikasi() {
  const pengguna = await getMySession();

  return (
    <NavbarAplikasi
      isSuperadmin={pengguna?.isSuperadmin ?? false}
      pengguna={pengguna ? { name: pengguna.name, image: pengguna.image } : null}
    />
  );
}
