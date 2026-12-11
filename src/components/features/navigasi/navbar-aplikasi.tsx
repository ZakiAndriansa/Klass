"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, Compass, FolderPlus, KeyRound, Plus } from "lucide-react";

import { FormMasukKelas } from "@/components/features/meja/form-masuk-kelas";
import { FormPengajuanKelas } from "@/components/features/meja/form-pengajuan-kelas";
import { Dialog } from "@/components/shared/dialog";
import { Navbar, type ItemNavigasi, type PenggunaNavbar } from "@/components/shared/navbar";
import { ToastRegion, useToast } from "@/components/shared/toast";
import { TombolKertas } from "@/components/shared/tombol-kertas";
import { cn } from "@/lib/utils";

import { DockBawahMobile } from "./dock-bawah-mobile";

export type TabAplikasi = "meja" | "kelas" | "profil";

type DialogCepat = "gabung" | "ajukan" | null;

/**
 * Daftar tab global area login. Selalu tampil seragam di `/dashboard`,
 * `/classes`, `/classes/[classId]/*`, dan `/profile` agar pengguna tidak
 * pernah kehilangan orientasi saat berpindah halaman.
 */
export function buatMenuAplikasi(aktif?: TabAplikasi, isSuperadmin = false): ItemNavigasi[] {
  return [
    {
      label: isSuperadmin ? "Loket" : "Meja",
      href: "/dashboard",
      aktif: aktif === "meja",
    },
    {
      label: "Kelas",
      href: "/classes",
      aktif: aktif === "kelas",
    },
    {
      label: "Profil",
      href: "/profile",
      aktif: aktif === "profil",
    },
  ];
}

function tabDariPathname(pathname: string | null): TabAplikasi | undefined {
  if (!pathname) return undefined;
  if (pathname.startsWith("/dashboard")) return "meja";
  if (pathname.startsWith("/classes")) return "kelas";
  if (pathname.startsWith("/profile")) return "profil";
  return undefined;
}

/**
 * Navbar konsisten untuk seluruh halaman setelah login.
 *
 * - Di desktop (`>= 768px`): tampil sebagai navbar atas klasik (logo Klass,
 *   tab Meja/Loket · Kelas · Profil, tombol `+ Gabung`, dan avatar profil bulat).
 * - Di mobile (`< 768px`): digantikan oleh `DockBawahMobile` berbentuk kacang
 *   3 lingkaran tersambung di bawah layar (kiri Profil, tengah Logo Klass besar,
 *   kanan ikon Gear untuk menu navigasi & aksi cepat).
 */
export function NavbarAplikasi({
  aktif,
  pengguna,
  isSuperadmin = false,
  memuat = false,
  className,
}: {
  aktif?: TabAplikasi;
  pengguna?: PenggunaNavbar | null;
  isSuperadmin?: boolean;
  memuat?: boolean;
  className?: string;
}) {
  const pathname = usePathname();
  const tabAktif = aktif ?? tabDariPathname(pathname);
  const [dialogAktif, setDialogAktif] = useState<DialogCepat>(null);
  const { daftar: daftarToast, tampilkan, tutup } = useToast();

  return (
    <>
      <Navbar
        className={cn("navbar--aplikasi", className)}
        merek="Klass"
        merekHref="/dashboard"
        item={buatMenuAplikasi(tabAktif, isSuperadmin)}
        aksiTambahan={
          pengguna || memuat ? (
            <MenuGabungAjukan saatBukaDialog={(jenis) => setDialogAktif(jenis)} />
          ) : null
        }
        pengguna={pengguna ?? null}
        profilMemuat={memuat && !pengguna}
        profilAktif={tabAktif === "profil"}
      />

      <DockBawahMobile
        tabAktif={tabAktif}
        pengguna={pengguna ?? null}
        isSuperadmin={isSuperadmin}
        saatBukaGabung={() => setDialogAktif("gabung")}
        saatBukaAjukan={() => setDialogAktif("ajukan")}
      />

      <Dialog
        terbuka={dialogAktif === "gabung"}
        saatTutup={() => setDialogAktif(null)}
        judul="Gabung kelas dengan kode"
      >
        {dialogAktif === "gabung" ? (
          <FormMasukKelas idAwal="navbar-gabung" saatBerhasil={() => setDialogAktif(null)} />
        ) : null}
      </Dialog>

      <Dialog
        terbuka={dialogAktif === "ajukan"}
        saatTutup={() => setDialogAktif(null)}
        judul="Ajukan kelas baru"
      >
        {dialogAktif === "ajukan" ? (
          <FormPengajuanKelas
            idAwal="navbar-ajuan"
            saatBerhasil={(kelas) => {
              setDialogAktif(null);
              tampilkan(
                `Pengajuan "${kelas.name}" terkirim. Menunggu tinjauan superadmin.`,
                "sukses",
              );
            }}
            saatBatal={() => setDialogAktif(null)}
          />
        ) : null}
      </Dialog>

      <ToastRegion daftar={daftarToast} saatTutup={tutup} />
    </>
  );
}

/**
 * Tombol `+ Gabung` beserta dropdown aksi cepat di navbar desktop.
 */
function MenuGabungAjukan({
  saatBukaDialog,
}: {
  saatBukaDialog: (jenis: Exclude<DialogCepat, null>) => void;
}) {
  const [menuTerbuka, setMenuTerbuka] = useState(false);
  const bungkusRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuTerbuka) return;

    function saatKlikLuar(e: MouseEvent) {
      if (bungkusRef.current && !bungkusRef.current.contains(e.target as Node)) {
        setMenuTerbuka(false);
      }
    }

    function saatTombolDitekan(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuTerbuka(false);
    }

    document.addEventListener("mousedown", saatKlikLuar);
    document.addEventListener("keydown", saatTombolDitekan);

    return () => {
      document.removeEventListener("mousedown", saatKlikLuar);
      document.removeEventListener("keydown", saatTombolDitekan);
    };
  }, [menuTerbuka]);

  function bukaDialog(jenis: Exclude<DialogCepat, null>) {
    setMenuTerbuka(false);
    saatBukaDialog(jenis);
  }

  return (
    <div className="navbar__cepat" ref={bungkusRef}>
      <TombolKertas
        type="button"
        variant="primary"
        size="sm"
        className="navbar__cepat-pemicu"
        aria-haspopup="menu"
        aria-expanded={menuTerbuka}
        aria-label="Gabung atau ajukan kelas"
        onClick={() => setMenuTerbuka((nilai) => !nilai)}
      >
        <Plus size={14} strokeWidth={2.5} aria-hidden="true" />
        <span>Gabung</span>
        <ChevronDown size={14} strokeWidth={2.2} aria-hidden="true" />
      </TombolKertas>

      {menuTerbuka ? (
        <div className="navbar__cepat-menu" role="menu" aria-label="Aksi cepat kelas">
          <button
            type="button"
            role="menuitem"
            className="navbar__cepat-item"
            onClick={() => bukaDialog("gabung")}
          >
            <span className="navbar__cepat-ikon" aria-hidden="true">
              <KeyRound size={15} />
            </span>
            <span className="navbar__cepat-teks">
              <span className="navbar__cepat-judul">Gabung pakai kode</span>
              <span className="navbar__cepat-ket">Masukkan kode undangan dari admin kelasmu.</span>
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            className="navbar__cepat-item"
            onClick={() => bukaDialog("ajukan")}
          >
            <span className="navbar__cepat-ikon" aria-hidden="true">
              <FolderPlus size={15} />
            </span>
            <span className="navbar__cepat-teks">
              <span className="navbar__cepat-judul">Ajukan kelas baru</span>
              <span className="navbar__cepat-ket">
                Buat ruang kelas baru untuk ditinjau superadmin.
              </span>
            </span>
          </button>

          <hr className="navbar__cepat-garis" />

          <Link
            href="/classes"
            role="menuitem"
            className="navbar__cepat-item"
            onClick={() => setMenuTerbuka(false)}
          >
            <span className="navbar__cepat-ikon" aria-hidden="true">
              <Compass size={15} />
            </span>
            <span className="navbar__cepat-teks">
              <span className="navbar__cepat-judul">Jelajahi kelas terdaftar</span>
              <span className="navbar__cepat-ket">
                Cari kelas terbuka yang bisa diikuti tanpa kode.
              </span>
            </span>
          </Link>
        </div>
      ) : null}
    </div>
  );
}
