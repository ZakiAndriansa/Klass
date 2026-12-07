import type { KelasInfo } from "@/components/features/kelas/tipe";
import { RangkaKelas, type TabKelas } from "@/components/features/kelas/rangka-kelas";
import type { AksesKelas } from "@/lib/akses-kelas";

import type { PenggunaHalaman } from "./muat-kelas";

/**
 * Pembungkus `RangkaKelas` dengan data pengguna dan hak akses sungguhan dari
 * `muatKonteksKelas(classId)`.
 */
export function RangkaKelasSesi({
  kelas,
  pengguna,
  akses,
  aktif,
  children,
}: {
  kelas: KelasInfo;
  pengguna: PenggunaHalaman;
  akses: AksesKelas;
  aktif: TabKelas;
  children: React.ReactNode;
}) {
  return (
    <RangkaKelas
      kelas={kelas}
      aktif={aktif}
      pengguna={{ name: pengguna.name, image: pengguna.image }}
      akses={akses}
      isSuperadmin={pengguna.isSuperadmin}
    >
      {children}
    </RangkaKelas>
  );
}
