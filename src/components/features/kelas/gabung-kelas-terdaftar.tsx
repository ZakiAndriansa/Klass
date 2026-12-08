"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Archive, ArrowLeft, Globe, UserPlus } from "lucide-react";

import { NavbarAplikasi } from "@/components/features/navigasi/navbar-aplikasi";
import { FieldError } from "@/components/shared/form";
import type { PenggunaNavbar } from "@/components/shared/navbar";
import { TombolKertas } from "@/components/shared/tombol-kertas";
import { api, ApiError } from "@/lib/api-client";
import type { MembershipDto } from "@/types/api/class-member";

/**
 * Tampilan saat pengguna yang belum bergabung membuka URL kelas terdaftar.
 *
 * `getMyClassAccess` mengembalikan `role: null` (bukan 403/404) untuk kelas
 * terdaftar sehingga pengguna bisa langsung bergabung lewat tombol ini.
 */
export function GabungKelasTerdaftar({
  classId,
  namaKelas,
  terkunci,
  pengguna,
  isSuperadmin = false,
}: {
  classId: string;
  namaKelas: string | null;
  terkunci: boolean;
  pengguna: PenggunaNavbar;
  isSuperadmin?: boolean;
}) {
  const router = useRouter();
  const [memproses, setMemproses] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);

  async function gabung() {
    setMemproses(true);
    setGalat(null);

    try {
      await api<MembershipDto>(`/classes/${classId}/join`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      router.refresh();
    } catch (kesalahan) {
      if (kesalahan instanceof ApiError) {
        setGalat(kesalahan.message);
      } else {
        setGalat("Tidak bisa menghubungi server. Coba lagi.");
      }
    } finally {
      setMemproses(false);
    }
  }

  return (
    <div className="kelas-page kelas-aksen--kuning">
      <NavbarAplikasi aktif="kelas" isSuperadmin={isSuperadmin} pengguna={pengguna} />

      <main className="kelas-main">
        <div className="kelas-main__inner container">
          <div className="kelas-kosong kelas-kosong--gabung">
            <Link className="kelas-crumb" href="/classes">
              <ArrowLeft size={15} aria-hidden="true" />
              Semua kelas
            </Link>

            <span className="kelas-kosong__ikon" aria-hidden="true">
              {terkunci ? <Archive size={22} /> : <Globe size={22} />}
            </span>

            <h1>{namaKelas ?? "Kelas terdaftar"}</h1>
            <p>
              {terkunci
                ? "Kelas ini sudah diarsipkan dan tidak lagi menerima anggota baru."
                : "Kamu belum menjadi anggota kelas ini. Bergabunglah untuk melihat jadwal, materi, tugas, dan daftar anggota."}
            </p>

            {galat ? <FieldError>{galat}</FieldError> : null}

            <div className="kelas-aksi-baris">
              {!terkunci ? (
                <TombolKertas
                  variant="primary"
                  size="sm"
                  sedangMemproses={memproses}
                  onClick={() => void gabung()}
                >
                  <UserPlus size={15} aria-hidden="true" />
                  Gabung ke kelas ini
                </TombolKertas>
              ) : null}
              <Link href="/classes" className="btn btn--secondary btn--sm">
                Kembali ke daftar kelas
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
