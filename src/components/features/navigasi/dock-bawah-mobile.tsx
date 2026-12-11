"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Compass, FolderPlus, KeyRound, LayoutDashboard, Settings, User } from "lucide-react";

import { AvatarPengguna } from "@/components/shared/avatar-pengguna";
import { LambangKlass } from "@/components/shared/lambang-klass";
import type { PenggunaNavbar } from "@/components/shared/navbar";
import { cn } from "@/lib/utils";

type TabAplikasi = "meja" | "kelas" | "profil";

/**
 * Navbar melayang di bagian bawah khusus tampilan mobile (< 768px).
 *
 * Berbentuk siluet "kacang" dari 3 lingkaran yang tersambung mulus:
 * - Kiri (lingkaran kecil): Profil pengguna (`/profile`)
 * - Tengah (lingkaran besar menonjol): Logo Klass (`/dashboard`)
 * - Kanan (lingkaran kecil): Ikon gear untuk menu cepat & pengaturan
 */
export function DockBawahMobile({
  tabAktif,
  pengguna,
  isSuperadmin = false,
  saatBukaGabung,
  saatBukaAjukan,
}: {
  tabAktif?: TabAplikasi;
  pengguna?: PenggunaNavbar | null;
  isSuperadmin?: boolean;
  saatBukaGabung: () => void;
  saatBukaAjukan: () => void;
}) {
  const pathname = usePathname();
  const [menuTerbuka, setMenuTerbuka] = useState(false);
  const wadahRef = useRef<HTMLDivElement>(null);

  const cocokKelas = pathname?.match(/^\/classes\/([^/]+)/);
  const classIdAktif = cocokKelas?.[1] ?? null;

  useEffect(() => {
    if (!menuTerbuka) return;

    function saatKlikLuar(e: MouseEvent) {
      if (wadahRef.current && !wadahRef.current.contains(e.target as Node)) {
        setMenuTerbuka(false);
      }
    }

    function saatTombol(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuTerbuka(false);
    }

    document.addEventListener("mousedown", saatKlikLuar);
    document.addEventListener("keydown", saatTombol);

    return () => {
      document.removeEventListener("mousedown", saatKlikLuar);
      document.removeEventListener("keydown", saatTombol);
    };
  }, [menuTerbuka]);

  return (
    <div ref={wadahRef} className="dock-mobile">
      {menuTerbuka ? (
        <div className="dock-mobile__menu" role="menu" aria-label="Menu navigasi dan pengaturan">
          <Link
            href="/dashboard"
            role="menuitem"
            className={cn("dock-mobile__item", tabAktif === "meja" && "is-active")}
            onClick={() => setMenuTerbuka(false)}
          >
            <span className="dock-mobile__item-ikon" aria-hidden="true">
              <LayoutDashboard size={15} />
            </span>
            <span>{isSuperadmin ? "Loket" : "Meja"}</span>
          </Link>

          <Link
            href="/classes"
            role="menuitem"
            className={cn("dock-mobile__item", tabAktif === "kelas" && "is-active")}
            onClick={() => setMenuTerbuka(false)}
          >
            <span className="dock-mobile__item-ikon" aria-hidden="true">
              <Compass size={15} />
            </span>
            <span>Daftar kelas</span>
          </Link>

          {classIdAktif ? (
            <Link
              href={`/classes/${classIdAktif}/settings`}
              role="menuitem"
              className="dock-mobile__item"
              onClick={() => setMenuTerbuka(false)}
            >
              <span className="dock-mobile__item-ikon" aria-hidden="true">
                <Settings size={15} />
              </span>
              <span>Pengaturan kelas</span>
            </Link>
          ) : null}

          <hr className="dock-mobile__garis" />

          <button
            type="button"
            role="menuitem"
            className="dock-mobile__item"
            onClick={() => {
              setMenuTerbuka(false);
              saatBukaGabung();
            }}
          >
            <span className="dock-mobile__item-ikon" aria-hidden="true">
              <KeyRound size={15} />
            </span>
            <span>Gabung pakai kode</span>
          </button>

          <button
            type="button"
            role="menuitem"
            className="dock-mobile__item"
            onClick={() => {
              setMenuTerbuka(false);
              saatBukaAjukan();
            }}
          >
            <span className="dock-mobile__item-ikon" aria-hidden="true">
              <FolderPlus size={15} />
            </span>
            <span>Ajukan kelas baru</span>
          </button>
        </div>
      ) : null}

      <nav className="dock-mobile__kacang" aria-label="Navigasi mobile">
        {/* Siluet 3 lingkaran tersambung mulus (bentuk kacang) */}
        <svg
          className="dock-mobile__bentuk"
          viewBox="0 0 248 92"
          width="248"
          height="92"
          aria-hidden="true"
        >
          <path
            d="M 67.8 32.2 Q 80 35 92.9 24.2 A 38 38 0 0 1 155.1 24.2 Q 168 35 180.2 32.2 A 28 28 0 1 1 180.2 71.8 Q 168 66 155.1 67.8 A 38 38 0 0 1 92.9 67.8 Q 80 66 67.8 71.8 A 28 28 0 1 1 67.8 32.2 Z"
            className="dock-mobile__jalur"
          />
        </svg>

        {/* Kiri: Profil */}
        <Link
          href="/profile"
          className={cn(
            "dock-mobile__tombol dock-mobile__tombol--kiri",
            tabAktif === "profil" && "is-active",
          )}
          aria-label={pengguna ? `Profil ${pengguna.name}` : "Profil"}
          aria-current={tabAktif === "profil" ? "page" : undefined}
          onClick={() => setMenuTerbuka(false)}
        >
          {pengguna ? (
            <AvatarPengguna nama={pengguna.name} image={pengguna.image} ukuran={36} />
          ) : (
            <User size={20} strokeWidth={2.2} aria-hidden="true" />
          )}
        </Link>

        {/* Tengah (lingkaran lebih besar): Logo Klass */}
        <Link
          href="/dashboard"
          className={cn(
            "dock-mobile__tombol dock-mobile__tombol--tengah",
            (tabAktif === "meja" || tabAktif === "kelas") && "is-active",
          )}
          aria-label={isSuperadmin ? "Klass — Loket" : "Klass — Beranda"}
          aria-current={tabAktif === "meja" ? "page" : undefined}
          onClick={() => setMenuTerbuka(false)}
        >
          <LambangKlass className="dock-mobile__logo" />
        </Link>

        {/* Kanan: Gear / Pengaturan & Menu Cepat */}
        <button
          type="button"
          className={cn("dock-mobile__tombol dock-mobile__tombol--kanan", menuTerbuka && "is-open")}
          aria-label={menuTerbuka ? "Tutup menu pengaturan" : "Buka menu pengaturan"}
          aria-expanded={menuTerbuka}
          aria-haspopup="menu"
          onClick={() => setMenuTerbuka((v) => !v)}
        >
          <Settings size={21} strokeWidth={2.2} className="dock-mobile__gear" aria-hidden="true" />
        </button>
      </nav>
    </div>
  );
}
